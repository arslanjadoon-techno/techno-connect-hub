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
import { ReconDateRangePicker } from "./components/ReconDateRangePicker";
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Loader2, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";

const TOLERANCE = 3;
const PAGE_SIZES = [50, 100, 200, 300, 500, 1000];
const MANUAL_FIELDS = ["chargeback", "expense", "short", "over", "cashInHand"] as const;

const MODES = {
  Cash: {
    salesKey: "cashSales",
    salesLabel: "Cash Sales",
    sources: [["loomis", "Loomis", true], ["twg", "TWG", true], ["brinks", "BRINKS", true], ["superior", "TIDEL", false], ["envelope", "envelope", false]],
    expense: true,
    banks: [["loomis", "loomisBank"], ["twg", "twgBank"], ["brinks", "brinksBank"]],
    cashInHand: true,
  },
  Card: {
    salesKey: "cardSales",
    salesLabel: "Card Sales",
    sources: [["cardPoint", "CardPointe", true], ["pioneer", "Pioneer", false], ["clover", "Clover", true]],
    expense: false,
    banks: [["cardPoint", "cardPointBank"], ["clover", "cloverBank"]],
    cashInHand: false,
  },
} as const;

type Mode = keyof typeof MODES;
type ManualField = (typeof MANUAL_FIELDS)[number];
type ManualValues = Record<ManualField, string>;
type StatusFilter = "all" | "reconciled" | "pending" | "exception";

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
  reconciled: boolean;
  source: number;
  bank: number;
  bankTotal: number;
  bankDifference: number;
  verified: boolean;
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
  const source = round2(config.banks.reduce((s, [key]) => s + v[key], 0));
  const bank = round2(config.banks.reduce((s, [, bankKey]) => s + v[bankKey], 0));
  const bankTotal = round2(bank + (config.cashInHand ? Math.abs(num(m.cashInHand)) : 0));
  const bankDifference = round2(source - bankTotal);
  return { ...row, sales, smallBalance, total: round2(collected + smallBalance), difference: round2(rawDifference - smallBalance), reconciled, source, bank, bankTotal, bankDifference, verified: Math.abs(bankDifference) <= TOLERANCE };
}

function Status({ ok, okLabel }: { ok: boolean; okLabel: string }) {
  return <span className={cn("font-medium", ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{ok ? okLabel : "Pending"}</span>;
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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(100);
  const tableRef = useRef<HTMLTableElement>(null);

  const loadRows = useCallback(async () => {
    if (!dateRange?.from) return;
    const from = formatApiDate(dateRange.from);
    const to = formatApiDate(dateRange.to ?? dateRange.from);
    try {
      setLoading(true);
      const [recon, adjustments] = await Promise.all([reconAdminService.getRecords(RECON_API_PATHS.getRecon, from, to), reconAdminService.getReconManualAdjustments(mode, from, to)]);
      const byKey = new Map(adjustments.map((a) => [`${a.storeCode}|${String(a.salesDate).slice(0, 10)}`, a]));
      const valueKeys = [MODES[mode].salesKey, ...MODES[mode].sources.map(([key]) => key), ...MODES[mode].banks.map(([, bankKey]) => bankKey)];
      setRows(
        recon
          .map((r) => {
            const salesDate = String(r.salesDate).slice(0, 10);
            const key = `${r.storeCode}|${salesDate}`;
            const manual = toManual(byKey.get(key), MODES[mode].expense ? num(r.expenses) : 0);
            return calculate({ key, storeCode: String(r.storeCode), salesDate, market: String(r.market ?? ""), address: String(r.address ?? ""), values: Object.fromEntries(valueKeys.map((k) => [k, num(r[k])])), manual, saved: manual }, mode);
          })
          .filter((r) => r.sales || r.total || r.bank),
      );
    } catch (error) {
      setRows([]);
      toast.error(error instanceof Error ? error.message : "Failed to load sales recon.");
    } finally {
      setLoading(false);
    }
  }, [dateRange, mode]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    setPage(0);
    setExpanded(null);
  }, [marketFilter, storeFilter, statusFilter, dateRange, mode]);

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.market).filter(Boolean))).sort(), [rows]);
  const storeOptions = useMemo(() => Array.from(new Map(rows.filter((r) => marketFilter === "all" || r.market === marketFilter).map((r) => [r.storeCode, r.address ? `${r.storeCode} - ${r.address}` : r.storeCode])).entries()).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })), [rows, marketFilter]);
  const scopedRows = useMemo(() => rows.filter((r) => (marketFilter === "all" || r.market === marketFilter) && (storeFilter === "all" || r.storeCode === storeFilter)), [rows, marketFilter, storeFilter]);

  const counts = useMemo(() => ({
    all: scopedRows.length,
    reconciled: scopedRows.filter((r) => r.reconciled).length,
    pending: scopedRows.filter((r) => !r.reconciled).length,
    exception: scopedRows.filter((r) => !r.reconciled || !r.verified).length,
  }), [scopedRows]);

  const visibleRows = useMemo(() => scopedRows.filter((r) => statusFilter === "all" || (statusFilter === "reconciled" && r.reconciled) || (statusFilter === "pending" && !r.reconciled) || (statusFilter === "exception" && (!r.reconciled || !r.verified))).sort((a, b) => a.salesDate.localeCompare(b.salesDate) || a.storeCode.localeCompare(b.storeCode, undefined, { numeric: true })), [scopedRows, statusFilter]);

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

  const columnCount = 12 + config.sources.length + (config.expense ? 1 : 0);
  const salmon = "bg-orange-100 dark:bg-orange-500/15";
  const blue = "bg-sky-100 dark:bg-sky-500/15";
  const bankStatus = (r: ReconRow) => (!r.source && !r.bankTotal ? <span className="text-muted-foreground">No Deposit</span> : <Status ok={r.verified} okLabel="Verified" />);
  const manualLabels = [["CHARGEBACK", "chargeback"], ...(config.expense ? [["EXPENSE", "expense"]] : []), ["SHORT", "short"], ["OVER", "over"]] as [string, ManualField][];

  const handleExport = () => {
    const exportRows = visibleRows.map((r) => ({ salesDate: r.salesDate, storeCode: r.storeCode, sales: r.sales, ...Object.fromEntries(config.sources.map(([key]) => [key, r.values[key]])), smallBalance: r.smallBalance, chargeback: num(r.manual.chargeback), expenses: num(r.manual.expense), short: num(r.manual.short), over: -num(r.manual.over), total: r.total, difference: r.difference, status: r.reconciled ? "Reconciled" : "Pending", source: r.source, bank: r.bank, cashInHand: num(r.manual.cashInHand), bankTotal: r.bankTotal, bankDifference: r.bankDifference, bankStatus: r.verified ? "Verified" : "Pending" }));
    const names: Record<string, string> = { salesDate: "Date", storeCode: "Store", sales: config.salesLabel, ...Object.fromEntries(config.sources.map(([key, label]) => [key, label])), smallBalance: "SMALL BALANCE", chargeback: "CHARGEBACK", expenses: "EXPENSE", short: "SHORT", over: "OVER", total: "TOTAL", difference: "Difference", status: "Status", source: "Source", bank: "Bank", cashInHand: "Cash in Hand", bankTotal: "Bank TOTAL", bankDifference: "Bank Difference", bankStatus: "Bank Status" };
    const columns = Object.keys(names).filter((k) => (k !== "expenses" || config.expense) && (k !== "cashInHand" || config.cashInHand));
    exportToExcel(exportRows, columns, names, { sheetName: `${mode} Recon`, fileName: `Sales_Recon_${mode}` });
  };

  const manualCell = (r: ReconRow, field: ManualField) => {
    return (
    <td className="border bg-amber-50 p-0 dark:bg-amber-500/10">
      <input type="number" step="0.01" min="0" value={r.manual[field]} onChange={(e) => setManual(r.key, field, e.target.value)} onBlur={() => void saveRow(r)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onClick={(e) => e.stopPropagation()} className="w-24 bg-transparent px-2 py-1.5 text-right tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-amber-400" />
    </td>
    );
  };

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Sales Recon</h1>
            <p className="text-sm text-muted-foreground">±${TOLERANCE} goes to Small Balance automatically · click a row to see bank</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} disabled={visibleRows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => void loadRows()} disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Select value={mode} onValueChange={(value) => setMode(value as Mode)}>
          <SelectTrigger className="h-9 w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Cash">Cash</SelectItem>
            <SelectItem value="Card">Card</SelectItem>
          </SelectContent>
        </Select>
        <ReconDateRangePicker value={dateRange} onChange={setDateRange} />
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
        <div className="flex gap-1 rounded-md border p-0.5">
          {([["all", "All"], ["reconciled", "Reconciled"], ["pending", "Pending"], ["exception", "Exception"]] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setStatusFilter(key)} className={cn("rounded px-2.5 py-1 text-sm", statusFilter === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {label} ({counts[key]})
            </button>
          ))}
        </div>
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
                <tr>
                  <th className={cn(th, "w-8")} />
                  <th className={cn(th, "text-left")}>Date</th>
                  <th className={cn(th, "text-left")}>Store</th>
                  <th className={cn(th, salmon)}>{config.salesLabel} (RTPOS)</th>
                  {config.sources.map(([key, label, bank]) => (
                    <th key={key} className={cn(th, blue, bank && "text-rose-600 dark:text-rose-400")}>{label}</th>
                  ))}
                  <th className={cn(th, salmon)}>SMALL BALANCE</th>
                  {manualLabels.map(([label]) => (
                    <th key={label} className={cn(th, salmon)}>{label}</th>
                  ))}
                  <th className={cn(th, "border-2 border-foreground/70")}>TOTAL</th>
                  <th className={th}>Difference</th>
                  <th className={cn(th, "text-center")}>{mode} Status</th>
                  <th className={cn(th, "text-center")}>Bank Status</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <Fragment key={r.key}>
                    <tr onClick={() => setExpanded(expanded === r.key ? null : r.key)} className={cn("cursor-pointer hover:bg-muted/40", expanded === r.key && "bg-muted/40")}>
                      <td className={cn(td, "px-1 text-center")}>
                        <ChevronRight className={cn("inline h-4 w-4 text-muted-foreground transition-transform", expanded === r.key && "rotate-90")} />
                      </td>
                      <td className={cn(td, "text-left")}>{r.salesDate}</td>
                      <td className={cn(td, "text-left font-medium")} title={r.address}>{r.storeCode}</td>
                      <td className={cn(td, "font-medium")}>{money(r.sales)}</td>
                      {config.sources.map(([key]) => (
                        <td key={key} className={td}>{money(r.values[key])}</td>
                      ))}
                      <td className={td}>{money(r.smallBalance)}</td>
                      {manualLabels.map(([, field]) => (
                        <Fragment key={field}>{manualCell(r, field)}</Fragment>
                      ))}
                      <td className={cn(td, "border-x-2 border-x-foreground/70 font-semibold")}>{money(r.total)}</td>
                      <td className={cn(td, "font-semibold", r.difference && "text-rose-600 dark:text-rose-400")}>{money(r.difference)}</td>
                      <td className={cn(td, "text-center")}><Status ok={r.reconciled} okLabel="Reconciled" /></td>
                      <td className={cn(td, "text-center")}>{bankStatus(r)}</td>
                    </tr>
                    {expanded === r.key && (
                      <tr>
                        <td colSpan={columnCount} className="border bg-muted/20 py-3 pl-12 pr-4">
                          <div className="mb-1.5 text-xs font-semibold">2 &nbsp;<span className="underline">VERIFIED REPORT</span> (Bank)</div>
                          <table className="min-w-[720px] border-collapse text-sm [&_td]:w-[120px] [&_th]:w-[120px]">
                            <thead>
                              <tr>
                                <th className={cn(th, salmon)}>Source</th>
                                <th className={cn(th, salmon)}>bank</th>
                                {config.cashInHand && <th className={cn(th, salmon)}>Cash in Hand</th>}
                                <th className={cn(th, "border-2 border-foreground/70")}>TOTAL</th>
                                <th className={th}>Difference</th>
                                <th className={cn(th, "text-center")}>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="bg-background">
                                <td className={td}>{money(r.source)}</td>
                                <td className={td}>{money(r.bank)}</td>
                                {config.cashInHand && manualCell(r, "cashInHand")}
                                <td className={cn(td, "border-x-2 border-x-foreground/70 font-semibold")}>{money(r.bankTotal)}</td>
                                <td className={cn(td, "font-semibold", Math.abs(r.bankDifference) > TOLERANCE && "text-rose-600 dark:text-rose-400")}>{money(r.bankDifference)}</td>
                                <td className={cn(td, "text-center")}>{bankStatus(r)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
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
