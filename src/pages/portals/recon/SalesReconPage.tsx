import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStickyThead } from "@/hooks/use-sticky-thead";
import type { DateRange } from "react-day-picker";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import type { ReconManualAdjustment } from "@/services/portals/recon/types";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Loader2, Minus, Plus, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";

const TOLERANCE = 3;
const PAGE_SIZES = [50, 100, 200, 300, 500, 1000];
const MANUAL_FIELDS = ["chargeback", "expense", "short", "over", "cashInHand"] as const;

const MODES = {
  Cash: {
    salesKey: "cashSales",
    salesLabel: "Cash Sales",
    sources: [["loomis", "Loomis", true], ["twg", "TWG", true], ["brinks", "BRINKS", true], ["superior", "TIDEL", false], ["envelope", "envelope", false]],
    totalToggle: true,
    expense: true,
    banks: [["loomis", "loomisBank"], ["twg", "twgBank"], ["brinks", "brinksBank"], ["superior", "superior"]],
    handSource: "envelope",
    cashInHand: true,
  },
  Card: {
    salesKey: "cardSales",
    salesLabel: "Card Sales",
    sources: [["cardPoint", "CardPoint", true], ["pioneer", "Pioneer", false], ["clover", "Clover", true]],
    totalToggle: true,
    expense: true,
    banks: [["cardPoint", "cardPointBank"], ["clover", "cloverBank"]],
    handSource: "",
    cashInHand: true,
  },
} as const;

type Mode = keyof typeof MODES;
type ManualField = (typeof MANUAL_FIELDS)[number];
type ManualValues = Record<ManualField, string>;
type CashStatus = "Pending" | "Reconciled";
type BankStatus = "Pending" | "Verified" | "-";

const CASH_STATUSES: CashStatus[] = ["Pending", "Reconciled"];
const BANK_STATUSES: BankStatus[] = ["Pending", "Verified"];

interface ReconRow {
  key: string;
  storeCode: string;
  salesDate: string;
  market: string;
  address: string;
  values: Record<string, number>;
  manual: ManualValues;
  saved: ManualValues;
  sales: number;
  smallBalance: number;
  total: number;
  difference: number;
  cashStatus: CashStatus;
  sourceBank: number;
  handSource: number;
  source: number;
  bank: number;
  bankTotal: number;
  bankDifference: number;
  bankStatus: BankStatus;
}

type BaseRow = Pick<ReconRow, "key" | "storeCode" | "salesDate" | "market" | "address" | "values" | "manual" | "saved">;

const num = (value: unknown) => Number(value) || 0;
const round2 = (value: number) => Math.round(value * 100) / 100;
const toManual = (adjustment: ReconManualAdjustment | undefined, systemExpense: number): ManualValues => ({ ...(Object.fromEntries(MANUAL_FIELDS.map((f) => [f, adjustment?.[f] != null ? String(adjustment[f]) : ""])) as ManualValues), ...(adjustment?.expense == null && systemExpense ? { expense: String(systemExpense) } : {}) });

function formatApiDate(date: Date): string {
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

function money(value: number): string {
  if (!value) return "-";
  const formatted = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `(${formatted})` : formatted;
}

function calculate(row: BaseRow, mode: Mode): ReconRow {
  const config = MODES[mode];
  const v = row.values;
  const m = row.manual;
  const sales = v[config.salesKey];
  const collected = round2(config.sources.reduce((s, [key]) => s + v[key], 0) + (config.expense ? Math.abs(num(m.expense)) : 0) + Math.abs(num(m.chargeback)) + Math.abs(num(m.short)) - Math.abs(num(m.over)));
  const rawDifference = round2(sales - collected);
  const reconciled = Math.abs(rawDifference) <= TOLERANCE;
  const smallBalance = reconciled ? rawDifference : 0;
  const sourceBank = round2(config.banks.reduce((s, [key]) => s + v[key], 0));
  const handSource = config.handSource ? v[config.handSource] : 0;
  const source = round2(sourceBank + handSource);
  const bank = round2(config.banks.reduce((s, [, bankKey]) => s + v[bankKey], 0));
  const bankTotal = round2(bank + (config.cashInHand ? Math.abs(num(m.cashInHand)) : 0));
  const bankDifference = round2(source - bankTotal);
  const cashStatus: CashStatus = sales && collected && reconciled ? "Reconciled" : "Pending";
  const bankStatus: BankStatus = !source && !bankTotal ? "-" : bankTotal && Math.abs(bankDifference) <= TOLERANCE ? "Verified" : "Pending";
  return { ...row, sales, smallBalance, total: round2(collected + smallBalance), difference: round2(rawDifference - smallBalance), cashStatus, sourceBank, handSource, source, bank, bankTotal, bankDifference, bankStatus };
}

function Status({ value }: { value: CashStatus | BankStatus }) {
  return <span className={cn("font-medium", value === "Reconciled" || value === "Verified" ? "text-emerald-600 dark:text-emerald-400" : value === "Pending" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{value}</span>;
}

const th = "whitespace-nowrap border px-2 py-2 text-right text-xs font-semibold";
const td = "whitespace-nowrap border px-2 py-1.5 text-right tabular-nums";

export default function SalesReconPage() {
  const [mode, setMode] = useState<Mode>("Cash");
  const config = MODES[mode];
  const [rows, setRows] = useState<ReconRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    const now = new Date();
    return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6), to: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
  });
  const [marketFilter, setMarketFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [cashFilter, setCashFilter] = useState("all");
  const [bankFilter, setBankFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [showSources, setShowSources] = useState(false);
  const [showBankSource, setShowBankSource] = useState(false);
  const [showBanks, setShowBanks] = useState(false);
  const [view, setView] = useState<"Reconciled" | "Verified">("Reconciled");
  const [pageSize, setPageSize] = useState(100);
  const tableRef = useRef<HTMLTableElement>(null);
  const requestRef = useRef(0);
  const reconCache = useRef(new Map<string, ReturnType<typeof reconAdminService.getRecords>>());

  const loadRows = useCallback(async (force = false) => {
    if (!dateRange?.from || !dateRange.to) return;
    const from = formatApiDate(dateRange.from);
    const to = formatApiDate(dateRange.to);
    const cacheKey = `${from}|${to}`;
    const requestId = ++requestRef.current;
    try {
      setLoading(true);
      if (force || !reconCache.current.has(cacheKey)) reconCache.current.set(cacheKey, reconAdminService.getRecords(RECON_API_PATHS.getRecon, from, to));
      const [recon, adjustments] = await Promise.all([reconCache.current.get(cacheKey)!, reconAdminService.getReconManualAdjustments(mode, from, to)]).catch((error) => {
        reconCache.current.delete(cacheKey);
        throw error;
      });
      if (requestId !== requestRef.current) return;
      const byKey = new Map(adjustments.map((a) => [`${a.storeCode}|${String(a.salesDate).slice(0, 10)}`, a]));
      const valueKeys = [MODES[mode].salesKey, ...MODES[mode].sources.map(([key]) => key), ...MODES[mode].banks.map(([, bankKey]) => bankKey)];
      setRows(
        recon
          .map((r) => {
            const salesDate = String(r.salesDate).slice(0, 10);
            const key = `${r.storeCode}|${salesDate}`;
            const manual = toManual(byKey.get(key), mode === "Cash" ? num(r.expenses) : 0);
            return calculate({ key, storeCode: String(r.storeCode), salesDate, market: String(r.market ?? ""), address: String(r.address ?? ""), values: Object.fromEntries(valueKeys.map((k) => [k, num(r[k])])), manual, saved: manual }, mode);
          })
          // .filter((r) => r.sales || r.total || r.bank),
          .filter((r) => r.sales && (r.bank || r.handSource)),
      );
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setRows([]);
      toast.error(error instanceof Error ? error.message : "Failed to load sales recon.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [dateRange, mode]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    setPage(0);
  }, [marketFilter, storeFilter, cashFilter, bankFilter, dateRange, mode]);

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.market).filter(Boolean))).sort(), [rows]);
  const storeOptions = useMemo(() => Array.from(new Map(rows.filter((r) => marketFilter === "all" || r.market === marketFilter).map((r) => [r.storeCode, r.address ? `${r.storeCode} - ${r.address}` : r.storeCode])).entries()).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })), [rows, marketFilter]);
  const scopedRows = useMemo(() => rows.filter((r) => (marketFilter === "all" || r.market === marketFilter) && (storeFilter === "all" || r.storeCode === storeFilter)), [rows, marketFilter, storeFilter]);

  const visibleRows = useMemo(() => scopedRows.filter((r) => (cashFilter === "all" || r.cashStatus === cashFilter) && (bankFilter === "all" || r.bankStatus === bankFilter)).sort((a, b) => a.salesDate.localeCompare(b.salesDate) || a.storeCode.localeCompare(b.storeCode, undefined, { numeric: true })), [scopedRows, cashFilter, bankFilter]);

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const pageRows = visibleRows.slice(page * pageSize, page * pageSize + pageSize);
  useStickyThead(tableRef, !loading && visibleRows.length > 0);

  const setManual = (key: string, field: ManualField, value: string) => setRows((prev) => prev.map((r) => (r.key === key ? calculate({ ...r, manual: { ...r.manual, [field]: value } }, mode) : r)));

  const saveRow = async (row: ReconRow) => {
    if (MANUAL_FIELDS.every((f) => row.manual[f] === row.saved[f])) return;
    try {
      await reconAdminService.saveReconManualAdjustment({ storeCode: row.storeCode, salesDate: row.salesDate, type: mode, ...(Object.fromEntries(MANUAL_FIELDS.map((f) => [f, row.manual[f] === "" ? null : Number(row.manual[f])])) as Record<ManualField, number | null>) });
      setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, saved: r.manual } : r)));
      toast.success(`${row.storeCode} saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    }
  };

  const sourcesOpen = !config.totalToggle || showSources;
  const salmon = "bg-orange-100 dark:bg-orange-500/15";
  const blue = "bg-sky-100 dark:bg-sky-500/15";
  const sourceLabel = (key: string) => config.sources.find(([k]) => k === key)?.[1] ?? key;
  const toggle = (open: boolean, onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} className="inline-flex cursor-pointer items-center gap-1 hover:text-primary">
      {open ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} {label}
    </button>
  );
  const manualLabels = [["CHARGEBACK", "chargeback"], ...(config.expense ? [["EXPENSE", "expense"]] : []), ["SHORT", "short"], ["OVER", "over"]] as [string, ManualField][];

  const handleExport = () => {
    const exportRows = visibleRows.map((r) => ({ salesDate: r.salesDate, storeCode: r.storeCode, sales: r.sales, ...Object.fromEntries(config.sources.map(([key]) => [key, r.values[key]])), smallBalance: r.smallBalance, chargeback: num(r.manual.chargeback), expenses: num(r.manual.expense), short: num(r.manual.short), over: -num(r.manual.over), total: r.total, difference: r.difference, status: r.cashStatus, source: r.source, bank: r.bank, cashInHand: num(r.manual.cashInHand), bankTotal: r.bankTotal, bankDifference: r.bankDifference, bankStatus: r.bankStatus }));
    const names: Record<string, string> = { salesDate: "Date", storeCode: "Store", sales: config.salesLabel, ...Object.fromEntries(config.sources.map(([key, label]) => [key, label])), smallBalance: "SMALL BALANCE", chargeback: "CHARGEBACK", expenses: "EXPENSE", short: "SHORT", over: "OVER", total: "TOTAL", difference: "Difference", status: "Status", source: "Source", bank: "Bank", cashInHand: "Cash in Hand", bankTotal: "Bank TOTAL", bankDifference: "Bank Difference", bankStatus: "Bank Status" };
    const columns = Object.keys(names).filter((k) => (k !== "expenses" || config.expense) && (k !== "cashInHand" || config.cashInHand));
    exportToExcel(exportRows, columns, names, { sheetName: `${mode} Recon`, fileName: `Sales_Recon_${mode}` });
  };

  const manualCell = (r: ReconRow, field: ManualField) => {
    return (
    <td className="border bg-amber-50 p-0 dark:bg-amber-500/10">
      <input type="number" step="0.01" min="0" value={r.manual[field]} onChange={(e) => setManual(r.key, field, e.target.value)} onBlur={() => void saveRow(r)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onClick={(e) => e.stopPropagation()} className="w-full min-w-24 bg-transparent px-2 py-1.5 text-center tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-amber-400" />
    </td>
    );
  };

  const verifiedHead = (
    <>
      <th className={cn(th, salmon, "text-center")}>{toggle(showBankSource, () => setShowBankSource(!showBankSource), "Source Bank")}</th>
      {showBankSource && config.banks.map(([key]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)}</th>
      ))}
      {config.handSource && <th className={cn(th, salmon, "text-center")}>Source Cash in Hand</th>}
      <th className={cn(th, salmon, "text-center")}>{toggle(showBanks, () => setShowBanks(!showBanks), "bank")}</th>
      {showBanks && config.banks.map(([key]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)} Bank</th>
      ))}
      {config.cashInHand && <th className={cn(th, salmon, "text-center")}>Cash in Hand</th>}
      <th className={cn(th, "border-2 border-foreground/70 text-center")}>TOTAL</th>
      <th className={cn(th, "text-center")}>Difference</th>
      <th className={cn(th, "text-center")}>Status</th>
    </>
  );

  const verifiedCells = (r: ReconRow) => (
    <>
      <td className={td}>{money(r.sourceBank)}</td>
      {showBankSource && config.banks.map(([key]) => (
        <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
      ))}
      {config.handSource && <td className={td}>{money(r.handSource)}</td>}
      <td className={td}>{money(r.bank)}</td>
      {showBanks && config.banks.map(([key, bankKey]) => (
        <td key={bankKey} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[bankKey])}</td>
      ))}
      {config.cashInHand && manualCell(r, "cashInHand")}
      <td className={cn(td, "border-x-2 border-x-foreground/70 font-semibold")}>{money(r.bankTotal)}</td>
      <td className={cn(td, "font-semibold", Math.abs(r.bankDifference) > TOLERANCE && "text-rose-600 dark:text-rose-400")}>{money(r.bankDifference)}</td>
      <td className={cn(td, "text-center")}><Status value={r.bankStatus} /></td>
    </>
  );

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Sales Recon</h1>
            <p className="text-sm text-muted-foreground">±${TOLERANCE} goes to Small Balance automatically</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} disabled={visibleRows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => void loadRows(true)} disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <Card data-sticky-bar className="sticky top-12 z-20 flex flex-wrap items-end gap-3 p-4">
        <Select value={mode} onValueChange={(value) => setMode(value as Mode)}>
          <SelectTrigger className="h-9 w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Cash">Cash</SelectItem>
            <SelectItem value="Card">Card</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex">
          <Button size="sm" className="h-9 rounded-r-none" variant={view === "Reconciled" ? "default" : "outline"} onClick={() => setView("Reconciled")}>Reconciled</Button>
          <Button size="sm" className="h-9 rounded-l-none" variant={view === "Verified" ? "default" : "outline"} onClick={() => setView("Verified")}>Verified Report</Button>
        </div>
        <ReconDateFilter value={dateRange} onSubmit={setDateRange} loading={loading} />
        <Select value={marketFilter} onValueChange={(value) => { setMarketFilter(value); setStoreFilter("all"); }}>
          <SelectTrigger className="h-9 w-44">
            <SelectValue placeholder="Market" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All markets</SelectItem>
            {marketOptions.map((market) => (
              <SelectItem key={market} value={market}>{market}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Popover open={storePickerOpen} onOpenChange={setStorePickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" role="combobox" className="flex h-9 w-64 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <span className={cn("truncate", storeFilter === "all" && "text-muted-foreground")}>{storeOptions.find(([store]) => store === storeFilter)?.[1] ?? "All stores"}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
              <CommandInput placeholder="Search Tech ID or address..." />
              <CommandList className="max-h-72">
                <CommandEmpty>No store found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="All stores" onSelect={() => { setStoreFilter("all"); setStorePickerOpen(false); }}>
                    <Check className={cn("mr-2 h-4 w-4 shrink-0", storeFilter === "all" ? "opacity-100" : "opacity-0")} />
                    All stores
                  </CommandItem>
                  {storeOptions.map(([store, label]) => (
                    <CommandItem key={store} value={label} onSelect={() => { setStoreFilter(store); setStorePickerOpen(false); }}>
                      <Check className={cn("mr-2 h-4 w-4 shrink-0", storeFilter === store ? "opacity-100" : "opacity-0")} />
                      <span className="truncate">{label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Select value={cashFilter} onValueChange={setCashFilter}>
          <SelectTrigger className="h-9 w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{mode} Status: All ({scopedRows.length})</SelectItem>
            {CASH_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{mode} Status: {s} ({scopedRows.filter((r) => r.cashStatus === s).length})</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={bankFilter} onValueChange={setBankFilter}>
          <SelectTrigger className="h-9 w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Bank Status: All ({scopedRows.length})</SelectItem>
            {BANK_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>Bank Status: {s} ({scopedRows.filter((r) => r.bankStatus === s).length})</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Calculating recon...</p>
          </div>
        ) : visibleRows.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No records for the selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table ref={tableRef} className="w-full border-collapse text-sm">
              <thead className="bg-background">
                {view === "Verified" ? (
                <tr>
                  <th className={cn(th, "text-left")}>Date</th>
                  <th className={cn(th, "text-left")}>Store</th>
                  {verifiedHead}
                </tr>
                ) : (
                <tr>
                  <th className={cn(th, "text-left")}>Date</th>
                  <th className={cn(th, "text-left")}>Store</th>
                  <th className={cn(th, salmon)}>{config.salesLabel} (RTPOS)</th>
                  {config.totalToggle && <th className={cn(th, blue)}>{toggle(showSources, () => setShowSources(!showSources), `${mode} Bank`)}</th>}
                  {sourcesOpen && config.sources.map(([key, label, bank]) => (
                    <th key={key} className={cn(th, blue, bank && "text-rose-600 dark:text-rose-400")}>{label}</th>
                  ))}
                  <th className={cn(th, salmon)}>SMALL BALANCE</th>
                  {manualLabels.map(([label]) => (
                    <th key={label} className={cn(th, salmon, "text-center")}>{label}</th>
                  ))}
                  <th className={cn(th, "border-2 border-foreground/70")}>TOTAL</th>
                  <th className={th}>Difference</th>
                  <th className={cn(th, "text-center")}>{mode} Status</th>
                  <th className={cn(th, "text-center")}>Bank Status</th>
                </tr>
                )}
              </thead>
              <tbody>
                {view === "Verified" ? pageRows.map((r) => (
                  <tr key={r.key} className="hover:bg-muted/40">
                    <td className={cn(td, "text-left")}>{r.salesDate}</td>
                    <td className={cn(td, "text-left font-medium")} title={r.address}>{r.storeCode}</td>
                    {verifiedCells(r)}
                  </tr>
                )) : pageRows.map((r) => (
                    <tr key={r.key} className="hover:bg-muted/40">
                      <td className={cn(td, "text-left")}>{r.salesDate}</td>
                      <td className={cn(td, "text-left font-medium")} title={r.address}>{r.storeCode}</td>
                      <td className={cn(td, "font-medium")}>{money(r.sales)}</td>
                      {config.totalToggle && <td className={cn(td, "font-medium")}>{money(config.sources.reduce((s, [key]) => s + r.values[key], 0))}</td>}
                      {sourcesOpen && config.sources.map(([key]) => (
                        <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
                      ))}
                      <td className={td}>{money(r.smallBalance)}</td>
                      {manualLabels.map(([, field]) => (
                        <Fragment key={field}>{manualCell(r, field)}</Fragment>
                      ))}
                      <td className={cn(td, "border-x-2 border-x-foreground/70 font-semibold")}>{money(r.total)}</td>
                      <td className={cn(td, "font-semibold", r.difference && "text-rose-600 dark:text-rose-400")}>{money(r.difference)}</td>
                      <td className={cn(td, "text-center")}><Status value={r.cashStatus} /></td>
                      <td className={cn(td, "text-center")}><Status value={r.bankStatus} /></td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && visibleRows.length > 0 && (
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Page {page + 1} of {pageCount} · {visibleRows.length} rows</span>
            <div className="flex items-center gap-1">
              <Select value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(0); }}>
                <SelectTrigger className="h-8 w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>{size} / page</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
