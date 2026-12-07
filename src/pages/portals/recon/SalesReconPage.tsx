import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { useStickyThead } from "@/hooks/use-sticky-thead";
import type { DateRange } from "react-day-picker";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import type { ReconManualAdjustment, ReconMappingType } from "@/services/portals/recon/types";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { BadgeCheck, Banknote, Check, ChevronLeft, CreditCard, ChevronRight, ChevronsUpDown, Download, Loader2, Minus, Plus, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";

const TOLERANCE = 3;
const PAGE_SIZES = [50, 100, 200, 300, 500, 1000];
const MANUAL_FIELDS = ["chargeback", "expense", "short", "over", "cashInHand", "cashInHandTypeId", "cashInHandMoveDate"] as const;
const DEPOSIT_MOVE = "Deposit Move";

const MODES = {
  Cash: {
    salesKey: "cashSales",
    salesLabel: "Cash Sales",
    sources: [["loomis", "Loomis", true], ["twg", "TWG", true], ["brinks", "BRINKS", true], ["superior", "TIDEL", false], ["envelope", "envelope", false]],
    handGroup: ["superior", "envelope"] as readonly string[],
    expense: true,
    banks: [["loomis", "loomisBank"], ["twg", "twgBank"], ["brinks", "brinksBank"], ["superior", "superior"]],
    cashInHand: true,
  },
  Card: {
    salesKey: "cardSales",
    salesLabel: "Card Sales",
    sources: [["cardPoint", "CardPoint", true], ["pioneer", "Pioneer", false], ["clover", "Clover", true]],
    handGroup: [] as readonly string[],
    expense: true,
    banks: [["cardPoint", "cardPointBank"], ["clover", "cloverBank"]],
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
  handBank: number;
  bankTotal: number;
  bankDifference: number;
  bankStatus: BankStatus;
}

type BaseRow = Pick<ReconRow, "key" | "storeCode" | "salesDate" | "market" | "address" | "values" | "manual" | "saved">;

const num = (value: unknown) => Number(value) || 0;
const round2 = (value: number) => Math.round(value * 100) / 100;
const toManual = (adjustment: ReconManualAdjustment | undefined, systemExpense: number): ManualValues => ({ ...(Object.fromEntries(MANUAL_FIELDS.map((f) => [f, adjustment?.[f] != null ? String(adjustment[f]).slice(0, f === "cashInHandMoveDate" ? 10 : undefined) : ""])) as ManualValues), ...(adjustment?.expense == null && systemExpense ? { expense: String(systemExpense) } : {}) });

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
  const sourceBank = round2(config.banks.reduce((s, [key]) => s + (config.handGroup.includes(key) ? 0 : v[key]), 0));
  const handSource = round2(config.handGroup.reduce((s, key) => s + v[key], 0));
  const source = round2(sourceBank + handSource);
  const bank = round2(config.banks.reduce((s, [key, bankKey]) => s + (config.handGroup.includes(key) ? 0 : v[bankKey]), 0));
  const handBank = round2(config.banks.reduce((s, [key, bankKey]) => s + (config.handGroup.includes(key) ? v[bankKey] : 0), 0));
  const cashInHand = m.cashInHandMoveDate ? -Math.abs(num(m.cashInHand)) : num(m.cashInHand);
  const bankTotal = round2(bank + handBank + (config.cashInHand ? cashInHand + num(v.moveIn) : 0));
  const bankDifference = round2(source - bankTotal);
  const cashStatus: CashStatus = sales && collected && reconciled ? "Reconciled" : "Pending";
  const bankStatus: BankStatus = !source && !bankTotal ? "-" : bankTotal && Math.abs(bankDifference) <= TOLERANCE ? "Verified" : "Pending";
  return { ...row, sales, smallBalance, total: round2(collected + smallBalance), difference: round2(rawDifference - smallBalance), cashStatus, sourceBank, handSource, source, bank, handBank, bankTotal, bankDifference, bankStatus };
}

function Status({ value }: { value: CashStatus | BankStatus }) {
  return <span className={cn("font-medium", value === "Reconciled" || value === "Verified" ? "text-emerald-600 dark:text-emerald-400" : value === "Pending" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{value}</span>;
}

const tabList = "h-11 gap-1 border bg-muted p-1";
const tabTrigger = "h-9 gap-2 px-5 text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow";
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
  const [showHandSources, setShowHandSources] = useState(false);
  const [showBankSource, setShowBankSource] = useState(false);
  const [showSourceHand, setShowSourceHand] = useState(false);
  const [showBanks, setShowBanks] = useState(false);
  const [view, setView] = useState<"Reconciled" | "Verified">("Reconciled");
  const [pageSize, setPageSize] = useState(100);
  const [cashInHandTypes, setCashInHandTypes] = useState<ReconMappingType[]>([]);
  const [newType, setNewType] = useState<{ key: string; name: string; saving: boolean } | null>(null);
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
      const moveIn = new Map<string, number>();
      adjustments.filter((a) => a.cashInHandMoveDate).forEach((a) => {
        const key = `${a.storeCode}|${String(a.cashInHandMoveDate).slice(0, 10)}`;
        moveIn.set(key, (moveIn.get(key) ?? 0) + Math.abs(num(a.cashInHand)));
      });
      const valueKeys = [MODES[mode].salesKey, ...MODES[mode].sources.map(([key]) => key), ...MODES[mode].banks.map(([, bankKey]) => bankKey)];
      setRows(
        recon
          .map((r) => {
            const salesDate = String(r.salesDate).slice(0, 10);
            const key = `${r.storeCode}|${salesDate}`;
            const manual = toManual(byKey.get(key), mode === "Cash" ? num(r.expenses) : 0);
            return calculate({ key, storeCode: String(r.storeCode), salesDate, market: String(r.market ?? ""), address: String(r.address ?? ""), values: { ...Object.fromEntries(valueKeys.map((k) => [k, num(r[k])])), moveIn: moveIn.get(key) ?? 0 }, manual, saved: manual }, mode);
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
    reconAdminService.getCashInHandTypes().then(setCashInHandTypes).catch(() => toast.error("Failed to load Cash in Hand types."));
  }, []);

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

  const setManual = (key: string, field: ManualField, value: string) => setRows((prev) => prev.map((r) => (r.key === key ? calculate({ ...r, manual: { ...r.manual, [field]: value, ...(field === "cashInHand" && value && !r.manual.cashInHandTypeId && cashInHandTypes[0] ? { cashInHandTypeId: String(cashInHandTypes[0].id) } : {}), ...(field === "cashInHand" && !value ? { cashInHandTypeId: "", cashInHandMoveDate: "" } : {}) } }, mode) : r)));

  const saveRow = async (row: ReconRow) => {
    if (MANUAL_FIELDS.every((f) => row.manual[f] === row.saved[f])) return;
    try {
      await reconAdminService.saveReconManualAdjustment({ storeCode: row.storeCode, salesDate: row.salesDate, type: mode, ...(Object.fromEntries(MANUAL_FIELDS.map((f) => [f, row.manual[f] === "" ? null : f === "cashInHandMoveDate" ? row.manual[f] : Number(row.manual[f])])) as Record<ManualField, number | null>), cashInHandMoveDate: row.manual.cashInHandMoveDate || null });
      const oldKey = row.saved.cashInHandMoveDate ? `${row.storeCode}|${row.saved.cashInHandMoveDate}` : "";
      const newKey = row.manual.cashInHandMoveDate ? `${row.storeCode}|${row.manual.cashInHandMoveDate}` : "";
      setRows((prev) => prev.map((r) => {
        const next = r.key === row.key ? { ...r, saved: r.manual } : r;
        const delta = (r.key === newKey ? Math.abs(num(row.manual.cashInHand)) : 0) - (r.key === oldKey ? Math.abs(num(row.saved.cashInHand)) : 0);
        return delta ? calculate({ ...next, values: { ...next.values, moveIn: next.values.moveIn + delta } }, mode) : next;
      }));
      toast.success(`${row.storeCode} saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    }
  };

  const changeManual = (row: ReconRow, patch: Partial<ManualValues>, save = false) => {
    const next = calculate({ ...row, manual: { ...row.manual, ...patch } }, mode);
    setRows((prev) => prev.map((r) => (r.key === row.key ? next : r)));
    if (save) void saveRow(next);
  };

  const saveOnLeave = (row: ReconRow) => (e: FocusEvent<HTMLTableRowElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void saveRow(row);
  };

  const changeCashInHandType = (row: ReconRow, value: string) => {
    if (value === "new") {
      setNewType({ key: row.key, name: "", saving: false });
      return;
    }
    changeManual(row, { cashInHandTypeId: value, cashInHandMoveDate: cashInHandTypes.find((t) => String(t.id) === value)?.name === DEPOSIT_MOVE ? row.manual.cashInHandMoveDate : "" });
  };

  const addNewType = async () => {
    const name = newType?.name.trim();
    if (!newType || !name) return;
    setNewType({ ...newType, saving: true });
    try {
      const added = await reconAdminService.addCashInHandType(name);
      setCashInHandTypes((prev) => [...prev, added]);
      const row = rows.find((r) => r.key === newType.key);
      if (row) changeManual(row, { cashInHandTypeId: String(added.id), cashInHandMoveDate: "" }, true);
      setNewType(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add type.");
      setNewType({ ...newType, saving: false });
    }
  };

  const statusFilter = (label: string, value: string, onChange: (value: string) => void, statuses: string[], field: "cashStatus" | "bankStatus") => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="cursor-pointer bg-transparent text-xs font-semibold outline-none">
      <option value="all">{label}: All ({scopedRows.length})</option>
      {statuses.map((s) => (
        <option key={s} value={s}>{label}: {s} ({scopedRows.filter((r) => r[field] === s).length})</option>
      ))}
    </select>
  );

  const sourceGroups = [
    { label: `${mode} Bank`, sources: config.sources.filter(([key]) => !config.handGroup.includes(key)), open: showSources, setOpen: setShowSources },
    { label: "Cash In Hand", sources: config.sources.filter(([key]) => config.handGroup.includes(key)), open: showHandSources, setOpen: setShowHandSources },
  ].filter((g) => g.sources.length);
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
    const exportRows = visibleRows.map((r) => ({ salesDate: r.salesDate, storeCode: r.storeCode, sales: r.sales, ...Object.fromEntries(config.sources.map(([key]) => [key, r.values[key]])), smallBalance: r.smallBalance, chargeback: num(r.manual.chargeback), expenses: num(r.manual.expense), short: num(r.manual.short), over: -num(r.manual.over), total: r.total, difference: r.difference, status: r.cashStatus, source: r.source, bank: r.bank, handBank: r.handBank, cashInHand: num(r.manual.cashInHand), cashInHandType: [cashInHandTypes.find((t) => String(t.id) === r.manual.cashInHandTypeId)?.name, r.manual.cashInHandMoveDate].filter(Boolean).join(" → "), bankTotal: r.bankTotal, bankDifference: r.bankDifference, bankStatus: r.bankStatus }));
    const names: Record<string, string> = { salesDate: "Date", storeCode: "Store", sales: config.salesLabel, ...Object.fromEntries(config.sources.map(([key, label]) => [key, label])), smallBalance: "SMALL BALANCE", chargeback: "CHARGEBACK", expenses: "EXPENSE", short: "SHORT", over: "OVER", total: "TOTAL", difference: "Difference", status: "Status", source: "Source", bank: "Bank", handBank: "TIDEL Bank", cashInHand: "Cash in Hand", cashInHandType: "Cash in Hand Type", bankTotal: "Bank TOTAL", bankDifference: "Bank Difference", bankStatus: "Bank Status" };
    const columns = Object.keys(names).filter((k) => (k !== "expenses" || config.expense) && (k !== "handBank" || handBanks.length > 0) &&((k !== "cashInHand" && k !== "cashInHandType") || config.cashInHand));
    exportToExcel(exportRows, columns, names, { sheetName: `${mode} Recon`, fileName: `Sales_Recon_${mode}` });
  };

  const manualCell = (r: ReconRow, field: ManualField) => {
    return (
    <td className="border bg-amber-50 p-0 dark:bg-amber-500/10">
      <input type="number" step="0.01" min="0" value={r.manual[field]} onChange={(e) => setManual(r.key, field, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onClick={(e) => e.stopPropagation()} className="w-full min-w-24 bg-transparent px-2 py-1.5 text-center tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-amber-400" />
    </td>
    );
  };

  const sourceBanks = config.banks.filter(([key]) => !config.handGroup.includes(key));
  const handBanks = config.banks.filter(([key]) => config.handGroup.includes(key));
  const sumOf = (value: (r: ReconRow) => number) => money(round2(visibleRows.reduce((s, r) => s + value(r), 0)));
  const sumTd = cn(td, "bg-muted font-semibold");
  const sumLabel = <td colSpan={2} className={cn(sumTd, "text-left")}>Total ({visibleRows.length})</td>;

  const verifiedSum = (
    <tr>
      {sumLabel}
      <td className={sumTd}>{sumOf((r) => r.sourceBank)}</td>
      {showBankSource && sourceBanks.map(([key]) => (
        <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
      ))}
      {config.handGroup.length > 0 && <td className={sumTd}>{sumOf((r) => r.handSource)}</td>}
      {showSourceHand && config.handGroup.map((key) => (
        <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
      ))}
      <td className={sumTd}>{sumOf((r) => r.bank)}</td>
      {showBanks && sourceBanks.map(([, bankKey]) => (
        <td key={bankKey} className={sumTd}>{sumOf((r) => r.values[bankKey])}</td>
      ))}
      {handBanks.map(([, bankKey]) => (
        <td key={bankKey} className={sumTd}>{sumOf((r) => r.values[bankKey])}</td>
      ))}
      {config.cashInHand && <td className={sumTd}>{sumOf((r) => (r.manual.cashInHandMoveDate ? -Math.abs(num(r.manual.cashInHand)) : num(r.manual.cashInHand)) + num(r.values.moveIn))}</td>}
      <td className={sumTd}>{sumOf((r) => r.bankTotal)}</td>
      <td className={sumTd}>{sumOf((r) => r.bankDifference)}</td>
      <td className={sumTd} />
    </tr>
  );

  const reconciledSum = (
    <tr>
      {sumLabel}
      <td className={sumTd}>{sumOf((r) => r.sales)}</td>
      {sourceGroups.map((g) => (
        <Fragment key={g.label}>
          <td className={sumTd}>{sumOf((r) => g.sources.reduce((s, [key]) => s + r.values[key], 0))}</td>
          {g.open && g.sources.map(([key]) => (
            <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
          ))}
        </Fragment>
      ))}
      <td className={sumTd}>{sumOf((r) => r.smallBalance)}</td>
      {manualLabels.map(([, field]) => (
        <td key={field} className={cn(sumTd, "text-center")}>{sumOf((r) => num(r.manual[field]))}</td>
      ))}
      <td className={sumTd}>{sumOf((r) => r.total)}</td>
      <td className={sumTd}>{sumOf((r) => r.difference)}</td>
      <td className={sumTd} />
      <td className={sumTd} />
    </tr>
  );

  const verifiedHead = (
    <>
      <th className={cn(th, salmon, "text-center")}>{toggle(showBankSource, () => setShowBankSource(!showBankSource), "Source Bank")}</th>
      {showBankSource && sourceBanks.map(([key]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)}</th>
      ))}
      {config.handGroup.length > 0 && <th className={cn(th, salmon, "text-center")}>{toggle(showSourceHand, () => setShowSourceHand(!showSourceHand), "Source Cash in Hand")}</th>}
      {showSourceHand && config.handGroup.map((key) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)}</th>
      ))}
      <th className={cn(th, salmon, "text-center")}>{toggle(showBanks, () => setShowBanks(!showBanks), "bank")}</th>
      {showBanks && sourceBanks.map(([key]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)} Bank</th>
      ))}
      {handBanks.map(([key]) => (
        <th key={key} className={cn(th, salmon, "text-center")}>{sourceLabel(key)} Bank</th>
      ))}
      {config.cashInHand && <th className={cn(th, salmon, "text-center")}>Cash in Hand</th>}
      <th className={cn(th, "border-2 border-foreground/70 text-center")}>TOTAL</th>
      <th className={cn(th, "text-center")}>Difference</th>
      <th className={cn(th, "text-center")}>{statusFilter("Status", bankFilter, setBankFilter, BANK_STATUSES, "bankStatus")}</th>
    </>
  );

  const verifiedCells = (r: ReconRow) => (
    <>
      <td className={td}>{money(r.sourceBank)}</td>
      {showBankSource && sourceBanks.map(([key]) => (
        <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
      ))}
      {config.handGroup.length > 0 && <td className={td}>{money(r.handSource)}</td>}
      {showSourceHand && config.handGroup.map((key) => (
        <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
      ))}
      <td className={td}>{money(r.bank)}</td>
      {showBanks && sourceBanks.map(([, bankKey]) => (
        <td key={bankKey} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[bankKey])}</td>
      ))}
      {handBanks.map(([, bankKey]) => (
        <td key={bankKey} className={td}>{money(r.values[bankKey])}</td>
      ))}
      {config.cashInHand && (
        <td className="border bg-amber-50 p-0 dark:bg-amber-500/10">
          <div className="flex items-center">
            <input type="number" step="0.01" value={r.manual.cashInHand} onChange={(e) => setManual(r.key, "cashInHand", e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="w-24 bg-transparent px-2 py-1.5 text-center tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-amber-400" />
            <select value={r.manual.cashInHandTypeId} onChange={(e) => changeCashInHandType(r, e.target.value)} className="h-7 cursor-pointer border-l bg-transparent px-1 text-xs outline-none">
              <option value="">Type</option>
              {cashInHandTypes.map((t) => (
                <option key={t.id} value={String(t.id)}>{t.name}</option>
              ))}
              <option value="new">+ New type</option>
            </select>
            {cashInHandTypes.find((t) => String(t.id) === r.manual.cashInHandTypeId)?.name === DEPOSIT_MOVE && (
              <input type="date" value={r.manual.cashInHandMoveDate} onChange={(e) => changeManual(r, { cashInHandMoveDate: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} title="Move to date" className="h-7 border-l bg-transparent px-1 text-xs outline-none" />
            )}
          </div>
          {r.values.moveIn ? <div className="px-2 pb-1 text-left text-[11px] text-muted-foreground">+{money(r.values.moveIn)} moved in</div> : null}
        </td>
      )}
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

      <div data-sticky-bar className="sticky top-12 z-20 space-y-3 bg-background py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)}>
          <TabsList className={tabList}>
            <TabsTrigger value="Cash" className={tabTrigger}><Banknote className="h-4 w-4" /> Cash</TabsTrigger>
            <TabsTrigger value="Card" className={tabTrigger}><CreditCard className="h-4 w-4" /> Card</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs value={view} onValueChange={(value) => setView(value as "Reconciled" | "Verified")}>
          <TabsList className={tabList}>
            <TabsTrigger value="Reconciled" className={tabTrigger}><Scale className="h-4 w-4" /> Reconciled</TabsTrigger>
            <TabsTrigger value="Verified" className={tabTrigger}><BadgeCheck className="h-4 w-4" /> Verified Report</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card className="flex flex-wrap items-end gap-3 p-4">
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
      </Card>
      </div>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Calculating recon...</p>
          </div>
        ) : scopedRows.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No records for the selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table ref={tableRef} className="w-full border-collapse text-sm">
              <thead className="bg-background">
                {view === "Verified" ? verifiedSum : reconciledSum}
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
                  {sourceGroups.map((g) => (
                    <Fragment key={g.label}>
                      <th className={cn(th, blue)}>{toggle(g.open, () => g.setOpen(!g.open), g.label)}</th>
                      {g.open && g.sources.map(([key, label, bank]) => (
                        <th key={key} className={cn(th, blue, bank && "text-rose-600 dark:text-rose-400")}>{label}</th>
                      ))}
                    </Fragment>
                  ))}
                  <th className={cn(th, salmon)}>SMALL BALANCE</th>
                  {manualLabels.map(([label]) => (
                    <th key={label} className={cn(th, salmon, "text-center")}>{label}</th>
                  ))}
                  <th className={cn(th, "border-2 border-foreground/70")}>TOTAL</th>
                  <th className={th}>Difference</th>
                  <th className={cn(th, "text-center")}>{statusFilter(`${mode} Status`, cashFilter, setCashFilter, CASH_STATUSES, "cashStatus")}</th>
                  <th className={cn(th, "text-center")}>{statusFilter("Bank Status", bankFilter, setBankFilter, BANK_STATUSES, "bankStatus")}</th>
                </tr>
                )}
              </thead>
              <tbody>
                {visibleRows.length === 0 && (
                  <tr>
                    <td colSpan={99} className="border py-10 text-center text-sm text-muted-foreground">No records for the selected status.</td>
                  </tr>
                )}
                {view === "Verified" ? pageRows.map((r) => (
                  <tr key={r.key} className="hover:bg-muted/40" onBlur={saveOnLeave(r)}>
                    <td className={cn(td, "text-left")}>{r.salesDate}</td>
                    <td className={cn(td, "text-left font-medium")} title={r.address}>{r.storeCode}</td>
                    {verifiedCells(r)}
                  </tr>
                )) : pageRows.map((r) => (
                    <tr key={r.key} className="hover:bg-muted/40" onBlur={saveOnLeave(r)}>
                      <td className={cn(td, "text-left")}>{r.salesDate}</td>
                      <td className={cn(td, "text-left font-medium")} title={r.address}>{r.storeCode}</td>
                      <td className={cn(td, "font-medium")}>{money(r.sales)}</td>
                      {sourceGroups.map((g) => (
                        <Fragment key={g.label}>
                          <td className={cn(td, "font-medium")}>{money(g.sources.reduce((s, [key]) => s + r.values[key], 0))}</td>
                          {g.open && g.sources.map(([key]) => (
                            <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
                          ))}
                        </Fragment>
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

      <Dialog open={!!newType} onOpenChange={(open) => !open && setNewType(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New Cash in Hand type</DialogTitle>
          </DialogHeader>
          <Input autoFocus placeholder="e.g. Deposit Rent" value={newType?.name ?? ""} maxLength={100} onChange={(e) => newType && setNewType({ ...newType, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && void addNewType()} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewType(null)}>Cancel</Button>
            <Button onClick={() => void addNewType()} disabled={!newType?.name.trim() || newType.saving}>
              {newType?.saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
