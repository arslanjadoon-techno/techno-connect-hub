import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStickyThead } from "@/hooks/use-sticky-thead";
import type { DateRange } from "react-day-picker";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import type { ReconAdjustmentDetail, ReconManualAdjustment, ReconManualEntry, ReconMapping, ReconMappingType, ReconLock } from "@/services/portals/recon/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { ReconSplitSheet, type EntryRow, type Split, type SplitLine } from "./components/ReconSplitSheet";
import { ReconAttachNew, ReconAttachmentList, ReconAttachmentsDialog, attachmentKeys } from "./components/ReconAttachmentsDialog";

import { ReconColumnReport, type ReportRow } from "./components/ReconColumnReport";
import { usersService } from "@/services/user-manager/users.service";
import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpDown, BadgeCheck, Paperclip, Banknote, ChevronLeft, CreditCard, ChevronRight, ChevronsUpDown, Download, FileText, Loader2, Minus, Plus, Pencil, RefreshCw, RotateCcw, Scale, Settings2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ReconAccess, ReconPage, SALES_RECON_PAGES, useReconAccess } from "./useReconAccess";
import { FIELD_TYPE_IDS, MANUAL_FIELDS, MODES, isDateLocked, OTHER, RECON_TYPE_IDS, fieldKeyById, otherModeOf, salesReconFields, sendFields, salesReconManualLabels, type ManualField, type Mode, type SalesReconView } from "./salesReconConfig";
import { useReconDateRange } from "./useReconDateRange";

const SMALL_BALANCE_SETTING = 1;
const ENVELOPE_ENTRY_TYPE = 2;
const MANUAL_ENTRY_TYPES: Record<string, number> = { dsiSales: 1, envelope: ENVELOPE_ENTRY_TYPE, expense: 3 };
const POPUP_HIDDEN = ["loomis", "twg", "brinks", "superior"];
let TOLERANCE = 3;
const PAGE_SIZES = [50, 100, 200, 300, 500, 1000];
const HIDDEN_KEY = "salesReconHiddenColumns";
const MAPPING_VENDORS: Record<number, string> = { 1: "Loomis", 2: "CardPoint", 3: "Tidel", 4: "TWG", 5: "Brinks" };
const MODE_MAPPING_TYPES: Record<string, number[]> = { Cash: [1, 3, 4, 5], Card: [2] };

type MachineMove = { typeId: number; key: string; periods: { storeCode: string; from: string; to: string }[] };

function readHidden(): Record<string, string[]> {
  try {
    const saved = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function toMoves(mappings: ReconMapping[]): MachineMove[] {
  const groups = new Map<string, ReconMapping[]>();
  mappings.filter((m) => m.storeCode).forEach((m) => {
    const groupKey = `${m.mappingTypeId}|${m.mappingKey.trim().toUpperCase()}`;
    groups.set(groupKey, [...(groups.get(groupKey) ?? []), m]);
  });
  return [...groups.values()].filter((g) => new Set(g.map((m) => m.storeCode!.toUpperCase())).size > 1).map((g) => ({ typeId: g[0].mappingTypeId, key: g[0].mappingKey, periods: g.map((m) => ({ storeCode: m.storeCode!.toUpperCase(), from: m.effectiveFrom ? String(m.effectiveFrom).slice(0, 10) : "", to: m.effectiveTo ? String(m.effectiveTo).slice(0, 10) : "" })).sort((a, b) => a.from.localeCompare(b.from)) }));
}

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
  adj?: Record<string, number>;
}

type Transfer = { key: string; from: string; amount: number; typeId: string; field: string };
type BaseRow = Pick<ReconRow, "key" | "storeCode" | "salesDate" | "market" | "address" | "values" | "manual">;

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

const cashInHandOf = (row: BaseRow) => round2(num(row.manual.cashInHand) + (row.values.envelopeActual ?? 0));

function calculate(row: BaseRow, mode: Mode): ReconRow {
  const config = MODES[mode];
  const v = row.values;
  const m = row.manual;
  const sales = round2(config.salesParts.reduce((s, [key]) => s + v[key], 0) + (config.dsi ? v.dsiSales ?? 0 : 0));
  const collected = round2(config.sources.reduce((s, [key]) => s + v[key], 0) + (config.expense ? Math.abs(num(m.expense)) : 0) + Math.abs(num(m.chargeback)) + Math.abs(num(m.short)) + (config.accCoverage ? Math.abs(num(m.accCoverage)) : 0) - Math.abs(num(m.over)) + num(v[OTHER]));
  const rawDifference = round2(sales - collected);
  const reconciled = Math.abs(rawDifference) <= TOLERANCE;
  const smallBalance = reconciled ? rawDifference : 0;
  const sourceBank = round2(config.banks.reduce((s, [key]) => s + (config.handGroup.includes(key) ? 0 : v[key]), 0));
  const handSource = round2(config.handGroup.reduce((s, key) => s + v[key], 0));
  const source = round2(sourceBank + handSource);
  const bank = round2(config.banks.reduce((s, [key, bankKey]) => s + (config.handGroup.includes(key) ? 0 : v[bankKey]), 0));
  const handBank = round2(config.banks.reduce((s, [key, bankKey]) => s + (config.handGroup.includes(key) ? v[bankKey] : 0), 0));
  const bankTotal = round2(bank + handBank + (config.cashInHand ? cashInHandOf(row) : 0));
  const bankDifference = round2(source - bankTotal);
  const cashStatus: CashStatus = sales && collected && reconciled ? "Reconciled" : "Pending";
  const bankStatus: BankStatus = !source && !bankTotal ? "-" : bankTotal && Math.abs(bankDifference) <= TOLERANCE ? "Verified" : "Pending";
  return { ...row, sales, smallBalance, total: round2(collected + smallBalance), difference: round2(rawDifference - smallBalance), cashStatus, sourceBank, handSource, source, bank, handBank, bankTotal, bankDifference, bankStatus };
}

type Splits = Record<string, Record<string, Split>>;
const day = (value: unknown) => String(value).slice(0, 10);

function toSplits(details: ReconAdjustmentDetail[], mode: Mode): Splits {
  const result: Splits = {};
  details.forEach((d) => {
    const fields = (result[`${mode}#${d.storeCode}|${day(d.salesDate)}`] ??= {});
    const split = (fields[d.field] ??= { base: d.baseAmount, lines: [], remarks: d.remarks ?? "" });
    split.lines.push({ amount: String(d.amount), storeCode: d.targetStoreCode, date: day(d.targetDate), typeId: d.adjustmentTypeId ? String(d.adjustmentTypeId) : "", ntid: d.ntid ?? "", mode: d.targetReconTypeId ? otherModeOf(mode) : "", field: d.targetReconTypeId ? fieldKeyById(d.targetFieldTypeId) : "" });
  });
  return result;
}

const toTransfers = (otherDetails: ReconAdjustmentDetail[], mode: Mode): Transfer[] => otherDetails.filter((d) => d.targetReconTypeId === RECON_TYPE_IDS[mode]).map((d) => ({ key: `${d.targetStoreCode}|${day(d.targetDate)}`, from: `${d.storeCode} · ${day(d.salesDate)}`, amount: d.amount, typeId: d.adjustmentTypeId ? String(d.adjustmentTypeId) : "", field: fieldKeyById(d.targetFieldTypeId) || d.field }));

const splitTransfers =(splits: Splits): Transfer[] => Object.entries(splits).flatMap(([splitKey, fields]) => Object.values(fields).flatMap((split) => split.lines.filter((l) => l.mode).map((l) => ({ key: `${l.storeCode}|${l.date}`, from: splitKey.split("#")[1].replace("|", " · "), amount: num(l.amount), typeId: l.typeId, field: l.field }))));

function baseRows(recon: Record<string, unknown>[], adjustments: ReconManualAdjustment[], mode: Mode): ReconRow[] {
  const byKey = new Map(adjustments.map((a) => [`${a.storeCode}|${day(a.salesDate)}`, a]));
  const valueKeys = [...MODES[mode].salesParts.map(([key]) => key), ...(MODES[mode].dsi ? ["dsiSales"] : []), ...MODES[mode].sources.map(([key]) => key), ...MODES[mode].banks.map(([, bankKey]) => bankKey), ...(MODES[mode].handGroup.includes("envelope") ? ["envelopeActual"] : []), OTHER];
  return recon.map((r) => {
    const salesDate = day(r.salesDate);
    const key = `${r.storeCode}|${salesDate}`;
    const manual = toManual(byKey.get(key), mode === "Cash" ? num(r.expenses) : 0);
    return calculate({ key, storeCode: String(r.storeCode), salesDate, market: String(r.market ?? ""), address: String(r.address ?? ""), values: Object.fromEntries(valueKeys.map((k) => [k, num(r[k])])), manual }, mode);
  });
}

function adjustRows(rows: ReconRow[], splits: Record<string, Record<string, Split>>, mode: Mode, transfers: Transfer[]): ReconRow[] {
  const adj = new Map<string, Record<string, number>>();
  const add = (key: string, field: string, amount: number) => adj.set(key, { ...adj.get(key), [field]: round2((adj.get(key)?.[field] ?? 0) + amount) });
  Object.entries(splits).forEach(([splitKey, fields]) => {
    const [splitMode, rowKey] = splitKey.split("#");
    if (splitMode !== mode) return;
    Object.entries(fields).forEach(([field, split]) => {
      if (field !== OTHER) add(rowKey, field, -split.base);
      split.lines.forEach((l) => {
        const target = `${l.storeCode}|${l.date}`;
        if (field === OTHER && (l.mode || target !== rowKey)) add(rowKey, field, -num(l.amount));
        if (!l.mode) add(target, field, num(l.amount));
      });
    });
  });
  transfers.forEach((t) => add(t.key, t.field, t.amount));
  if (!adj.size) return rows;
  return rows.map((r) => {
    const a = adj.get(r.key);
    if (!a) return r;
    const values = { ...r.values };
    const manual = { ...r.manual };
    Object.entries(a).forEach(([field, amount]) => {
      if ((MANUAL_FIELDS as readonly string[]).includes(field)) manual[field as ManualField] = String(round2(num(manual[field as ManualField]) + amount));
      else values[field] = round2((values[field] ?? 0) + amount);
    });
    return { ...calculate({ ...r, values, manual }, mode), adj: a };
  });
}

function Status({ value }: { value: CashStatus | BankStatus }) {
  return <span className={cn("font-medium", value === "Reconciled" || value === "Verified" ? "text-emerald-600 dark:text-emerald-400" : value === "Pending" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{value}</span>;
}

const tabList = "h-11 gap-1 border bg-muted p-1";
const tabTrigger = "h-9 gap-2 px-5 text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow";
const th = "whitespace-nowrap border px-2 py-2 text-right text-xs font-semibold";
const td = "whitespace-nowrap border px-2 py-1.5 text-right tabular-nums";
const fixDate = "sticky left-0 z-[2] w-[96px] min-w-[96px] max-w-[96px] bg-background";
const fixStore = "sticky left-[96px] z-[2] w-[96px] min-w-[96px] max-w-[96px] bg-background";
const fixMarket = "sticky left-[192px] z-[2] w-[120px] min-w-[120px] max-w-[120px] truncate bg-background shadow-[2px_0_0_hsl(var(--border))]";

export default function SalesReconPage() {
  const access = useReconAccess();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(searchParams.get("mode") === "Card" ? "Card" : "Cash");
  const config = MODES[mode];
  const [rows, setRows] = useState<ReconRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { dateRange, setDateRange } = useReconDateRange(true);
  const [marketFilter, setMarketFilter] = useState<string[]>([]);
  const [marketPickerOpen, setMarketPickerOpen] = useState(false);
  const [storeFilter, setStoreFilter] = useState<string[]>(searchParams.get("store") ? [searchParams.get("store")!] : []);
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [cashFilter, setCashFilter] = useState("all");
  const [bankFilter, setBankFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [showSources, setShowSources] = useState(false);
  const [showHandSources, setShowHandSources] = useState(false);
  const [showBankSource, setShowBankSource] = useState(false);
  const [showSourceHand, setShowSourceHand] = useState(false);
  const [showBanks, setShowBanks] = useState(false);
  const [view, setView] = useState<SalesReconView>("Reconciled");
  const pageId = SALES_RECON_PAGES[mode][view];
  const canView = (m: Mode, v: SalesReconView) => access.can(SALES_RECON_PAGES[m][v], ReconAccess.View);
  useEffect(() => {
    if (!access.loaded || canView(mode, view)) return;
    const next = (["Cash", "Card"] as Mode[]).flatMap((m) => (["Reconciled", "Verified"] as SalesReconView[]).map((v) => [m, v] as const)).find(([m, v]) => canView(m, v));
    if (next) {
      setMode(next[0]);
      setView(next[1]);
    }
  }, [access.loaded, mode, view]);
  const [pageSize, setPageSize] = useState(100);
  const [adjustmentTypes, setAdjustmentTypes] = useState<ReconMappingType[]>([]);
  const [splits, setSplits] = useState<Record<string, Record<string, Split>>>({});
  const [panel, setPanel] = useState<{ key: string; field: string } | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [other, setOther] = useState<{ rows: ReconRow[]; splits: Splits }>({ rows: [], splits: {} });
  const [months, setMonths] = useState<Record<string, { rows: ReconRow[]; splits: Splits; transfers: Transfer[]; otherRows: ReconRow[]; otherSplits: Splits }>>({});
  const monthLoads = useRef(new Set<string>());
  const [monthsLoading, setMonthsLoading] = useState(0);
  const [report, setReport] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Map<string, string> | null>(null);
  const [envelopeEntries, setEnvelopeEntries] = useState<ReconManualEntry[]>([]);
  const [attachKey, setAttachKey] = useState<string | null>(null);
  const [hiddenColumns, setHiddenColumns] = useState<Record<string, string[]>>(readHidden);
  const [movedOnly, setMovedOnly] = useState(false);
  const [goTarget, setGoTarget] = useState<{ key: string; mode: Mode } | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [moves, setMoves] = useState<MachineMove[]>([]);
  const [tolerance, setTolerance] = useState(TOLERANCE);
  const [locks, setLocks] = useState<ReconLock[]>([]);
  useEffect(() => { reconAdminService.getReconLocks().then(setLocks).catch(() => setLocks([])); }, []);
  const [toleranceDraft, setToleranceDraft] = useState<string | null>(null);
  const [toleranceSaving, setToleranceSaving] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const reconCache = useRef(new Map<string, ReturnType<typeof reconAdminService.getRecords>>());

  const loadEnvelopes = useCallback(async () => {
    if (!dateRange?.from || !dateRange.to) return;
    const from = formatApiDate(dateRange.from), to = formatApiDate(dateRange.to);
    const all = [await reconAdminService.getManualEntries(ENVELOPE_ENTRY_TYPE, from, to).catch(() => [] as ReconManualEntry[])];
    setEnvelopeEntries(all.flat());
  }, [dateRange]);

  const envelopes = useMemo(() => {
    const map = new Map<string, ReconManualEntry[]>();
    envelopeEntries.filter((e) => Number(e.entryType) === ENVELOPE_ENTRY_TYPE).forEach((e) => {
      const key = `${String(e.storeCode ?? "").trim().toUpperCase()}|${String(e.entryDate ?? "").slice(0, 10)}`;
      map.set(key, [...(map.get(key) ?? []), e]);
    });
    return map;
  }, [envelopeEntries]);

  const loadRows = useCallback(async (force = false) => {
    if (!dateRange?.from || !dateRange.to) return;
    const from = formatApiDate(dateRange.from);
    const to = formatApiDate(dateRange.to);
    const cacheKey = `${from}|${to}`;
    const requestId = ++requestRef.current;
    try {
      setLoading(true);
      if (force || !reconCache.current.has(cacheKey)) reconCache.current.set(cacheKey, reconAdminService.getRecords(RECON_API_PATHS.getRecon, from, to));
      const otherMode = otherModeOf(mode);
      const [recon, adjustments, details, otherDetails, otherAdjustments, settings] = await Promise.all([reconCache.current.get(cacheKey)!, reconAdminService.getReconManualAdjustments(mode, from, to), reconAdminService.getReconAdjustmentDetails(mode, from, to), reconAdminService.getReconAdjustmentDetails(otherMode, from, to), reconAdminService.getReconManualAdjustments(otherMode, from, to), reconAdminService.getReconSettings().catch(() => [])]).catch((error) => {
        reconCache.current.delete(cacheKey);
        throw error;
      });
      if (requestId !== requestRef.current) return;
      const toleranceSetting = settings.find((s) => s.id === SMALL_BALANCE_SETTING);
      if (toleranceSetting) {
        TOLERANCE = Number(toleranceSetting.value);
        setTolerance(TOLERANCE);
      }
      setSplits(toSplits(details, mode));
      setTransfers(toTransfers(otherDetails, mode));
      if (mode === "Cash") void loadEnvelopes();
      setMonths({});
      monthLoads.current.clear();
      setOther({ rows: baseRows(recon, otherAdjustments, otherMode), splits: toSplits(otherDetails, otherMode) });
      setRows(baseRows(recon, adjustments, mode).filter((r) => r.sales || r.total || r.bank));
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setRows([]);
      toast.error(error instanceof Error ? error.message : "Failed to load sales recon.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [dateRange, mode, loadEnvelopes]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    reconAdminService.getAdjustmentTypes().then(setAdjustmentTypes).catch(() => toast.error("Failed to load adjustment types."));
    Promise.all(Object.keys(MAPPING_VENDORS).map((id) => reconAdminService.getMappings(Number(id)))).then((all) => setMoves(toMoves(all.flat()))).catch(() => setMoves([]));
  }, []);

  useEffect(() => {
    setPage(0);
  }, [marketFilter, storeFilter, cashFilter, bankFilter, dateRange, mode, movedOnly, sort]);

  useEffect(() => {
    setSort(null);
  }, [mode, view]);

  const hidden = new Set(hiddenColumns[mode] ?? []);
  const shown = (id: string) => !hidden.has(id);
  const saveHidden = (ids: string[]) => setHiddenColumns((prev) => {
    const next = { ...prev, [mode]: ids };
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      return next;
    }
    return next;
  });
  const toggleColumn = (id: string) => saveHidden(hidden.has(id) ? [...hidden].filter((c) => c !== id) : [...hidden, id]);

  const moveNote = useCallback((r: Pick<ReconRow, "storeCode" | "salesDate">) => moves.filter((m) => MODE_MAPPING_TYPES[mode].includes(m.typeId) && m.periods.some((p) => p.storeCode === r.storeCode.toUpperCase() && (!p.from || p.from <= r.salesDate) && (!p.to || p.to >= r.salesDate))).map((m) => `${MAPPING_VENDORS[m.typeId]} ${m.key}: ${m.periods.map((p) => `${p.storeCode} ${p.from && p.to ? `${p.from} to ${p.to}` : p.to ? `till ${p.to}` : p.from ? `from ${p.from}` : ""}`.trim()).join(" → ")}`).join("\n"), [moves, mode]);

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.market).filter(Boolean))).sort(), [rows]);
  const inMarket = (market: string) => marketFilter.length === 0 || marketFilter.includes(market);
  const storeOptions = useMemo(() => Array.from(new Map(rows.filter((r) => inMarket(r.market)).map((r) => [r.storeCode, r.address ? `${r.storeCode} - ${r.address}` : r.storeCode])).entries()).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })), [rows, marketFilter]);
  const displayRows = useMemo(() => adjustRows(rows, splits, mode, transfers), [rows, splits, mode, transfers]);

  const scopedRows = useMemo(() => displayRows.filter((r) => inMarket(r.market) && (storeFilter.length === 0 || storeFilter.includes(r.storeCode))),[displayRows, marketFilter, storeFilter]);

  const movedCount = useMemo(() => scopedRows.filter((r) => moveNote(r)).length, [scopedRows, moveNote]);
  const sortValue = useCallback((r: ReconRow, key: string) => {
    if (["smallBalance", "total", "difference", "sourceBank", "handSource", "bank", "bankTotal", "bankDifference"].includes(key)) return r[key as "total"];
    if (key === "totalAdj") return round2(r.total - config.sources.reduce((s, [k]) => s + (r.values[k] ?? 0), 0));
    if (key.startsWith("group:")) return (key === "group:Cash In Hand" ? config.handGroup : config.sources.map(([k]) => k).filter((k) => !config.handGroup.includes(k))).reduce((s, k) => s + (r.values[k] ?? 0), 0);
    if ((MANUAL_FIELDS as readonly string[]).includes(key)) return key === "cashInHand" ? cashInHandOf(r) : num(r.manual[key as ManualField]);
    return r.values[key] ?? 0;
  }, [config]);
  const visibleRows = useMemo(() => scopedRows.filter((r) => (cashFilter === "all" || r.cashStatus === cashFilter) && (bankFilter === "all" || r.bankStatus === bankFilter) && (!movedOnly || moveNote(r))).sort((a, b) => (sort ? (sortValue(a, sort.key) - sortValue(b, sort.key)) * (sort.desc ? -1 : 1) : 0) || a.salesDate.localeCompare(b.salesDate) || a.storeCode.localeCompare(b.storeCode, undefined, { numeric: true })), [scopedRows, cashFilter, bankFilter, movedOnly, moveNote, sort, sortValue]);

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const pageRows = visibleRows.slice(page * pageSize, page * pageSize + pageSize);
  useStickyThead(tableRef, !loading && visibleRows.length > 0);
  useEffect(() => {
    if (!goTarget || loading || mode !== goTarget.mode) return;
    const index = visibleRows.findIndex((r) => r.key === goTarget.key);
    if (index < 0 && (marketFilter.length || storeFilter.length || cashFilter !== "all" || bankFilter !== "all" || movedOnly)) { setMarketFilter([]); setStoreFilter([]); setCashFilter("all"); setBankFilter("all"); setMovedOnly(false); return; }
    setGoTarget(null);
    if (index < 0) { toast.error("Record is not in the selected date range."); return; }
    setPage(Math.floor(index / pageSize));
    setHighlightKey(goTarget.key);
  }, [goTarget, loading, mode, visibleRows]);
  useEffect(() => {
    if (!highlightKey) return;
    const frame = requestAnimationFrame(() => document.getElementById(`recon-row-${highlightKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    const timer = setTimeout(() => setHighlightKey(null), 4000);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [highlightKey, page]);
  const goToRecord = (key: string, target: string) => {
    setPanel(null);
    setGoTarget({ key, mode: target as Mode });
    if (target !== mode) { setLoading(true); setMode(target as Mode); }
  };

  const statusFilter = (label: string, value: string, onChange: (value: string) => void, statuses: string[], field: "cashStatus" | "bankStatus") => (
    <select value={value} onChange={(e) => { onChange(e.target.value); e.target.blur(); }} onWheel={(e) => e.currentTarget.blur()} className="cursor-pointer bg-transparent text-xs font-semibold outline-none">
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
  const manualLabels = salesReconManualLabels(mode);
  const salesKey = config.salesParts[0][0];
  const showAdjCol = (id: string) => showAdjustments && shown("adjustments") && shown(id);
  const showDsiCol = config.dsi && shown("dsiSales");
  const groupId = (label: string) => `group:${label}`;
  const handBankId = (bankKey: string) => `hand:${bankKey}`;
  const columnOptions: [string, string][] = view === "Verified"
    ? [["sourceBank", "Source Bank"], ...(config.handGroup.length > 0 ? [["handSource", "Source Cash in Hand"] as [string, string]] : []), ["bank", "Bank"], ...config.banks.filter(([key]) => config.handGroup.includes(key)).map(([key, bankKey]) => [handBankId(bankKey), `${sourceLabel(key)} Bank`] as [string, string]), ...(config.cashInHand ? [["cashInHand", "Cash in Hand"] as [string, string]] : [])]
    : [...config.salesParts.slice(1).map(([key, label]) => [key, label] as [string, string]), [salesKey, config.salesParts[0][1]], ...(config.dsi ? [["dsiSales", "Other Sales"] as [string, string]] : []), ...sourceGroups.map((g) => [groupId(g.label), g.label] as [string, string]), ["adjustments", "Total Adjustments"], ["smallBalance", "Small Balance"], ...manualLabels.map(([label, field]) => [field, label.charAt(0) + label.slice(1).toLowerCase()] as [string, string]), [OTHER, "Other Adj"]];
  const hiddenCount = columnOptions.filter(([id]) => hidden.has(id)).length;

  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    const exportHide: Record<string, string> = { ...Object.fromEntries(config.salesParts.slice(1).map(([key]) => [key, key])), sales: salesKey, ...Object.fromEntries(sourceGroups.flatMap((g) => g.sources.map(([key]) => [key, groupId(g.label)]))), totalAdjustments: "adjustments", smallBalance: "smallBalance", chargeback: "chargeback", expenses: "expense", short: "short", over: "over", accCoverage: "accCoverage", dsiSales: "dsiSales", otherAdjustment: OTHER, bank: "bank", handBank: handBankId(handBanks[0]?.[1] ?? ""), cashInHand: "cashInHand", source: hidden.has("sourceBank") && hidden.has("handSource") ? "sourceBank" : "" };
    const exportRows = visibleRows.map((r) => ({ salesDate: r.salesDate, storeCode: r.storeCode, market: r.market, machineMoved: moveNote(r), sales: r.values[salesKey], dsiSales: r.values.dsiSales ?? 0, ...Object.fromEntries(config.salesParts.slice(1).map(([key]) => [key, r.values[key]])), ...Object.fromEntries(config.sources.map(([key]) => [key, r.values[key]])), totalAdjustments: sortValue(r, "totalAdj"), smallBalance: r.smallBalance, chargeback: num(r.manual.chargeback), expenses: num(r.manual.expense), short: num(r.manual.short), over: -num(r.manual.over), accCoverage: num(r.manual.accCoverage), otherAdjustment: num(r.values[OTHER]), total: r.total, difference: r.difference, status: r.cashStatus, source: r.source, bank: r.bank, handBank: r.handBank, cashInHand: cashInHandOf(r), bankTotal: r.bankTotal, bankDifference: r.bankDifference, bankStatus: r.bankStatus }));
    const names: Record<string, string> = { salesDate: "Date", storeCode: "Store", market: "Market", machineMoved: "Machine Moved", ...Object.fromEntries(config.salesParts.slice(1).map(([key, label]) => [key, label])), sales: config.salesParts[0][1], dsiSales: "Other Sales", ...Object.fromEntries(config.sources.map(([key, label]) => [key, label])), totalAdjustments: "TOTAL ADJUSTMENTS", smallBalance: "SMALL BALANCE", chargeback: "RETRACTORS", expenses: "EXPENSE", short: "SHORT", over: "OVER", accCoverage: "ACC COVERAGE", otherAdjustment: "OTHER ADJ", total: "TOTAL", difference: "Difference", status: "Status", source: "Source", bank: "Bank", handBank: "Tidel Bank", cashInHand: "Cash in Hand", bankTotal: "Bank TOTAL", bankDifference: "Bank Difference", bankStatus: "Bank Status" };
    const columns = Object.keys(names).filter((k) => (k !== "expenses" || config.expense) && (k !== "handBank" || handBanks.length > 0) && (k !== "cashInHand" || config.cashInHand) && (k !== "dsiSales" || config.dsi) && (k !== "accCoverage" || config.accCoverage) && (k !== "machineMoved" || exportRows.some((r) => r.machineMoved)) && !hidden.has(exportHide[k] ?? ""));
    setExporting(true);
    try {
      const details = await exportDetails();
      const detailNames: Record<string, string> = { column: "Column", salesDate: "Date", storeCode: "Tech ID", amount: "Amount", type: "Type / Category", employee: "Employee", moved: "Moved", remarks: "Remarks" };
      exportToExcel(exportRows, columns, names, { sheetName: `${mode} Recon`, fileName: `Sales_Recon_${mode}`, extraSheets: [{ name: "Adjustment Details", data: details, columns: Object.keys(detailNames), headerMap: detailNames }] });
    } finally {
      setExporting(false);
    }
  };

  const openPanel = (key: string, field: string) => {
    if (window.getSelection()?.toString()) return;
    if (isDateLocked(locks, FIELD_TYPE_IDS[field], key.split("|")[1] ?? "")) toast.warning(`${key.split("|")[1]} is locked for this column. Please contact admin to allow.`);
    setPanel({ key, field });
  };

  const isManual = (field: string) => (MANUAL_FIELDS as readonly string[]).includes(field);
  const cellValue = (r: ReconRow, field: string) => (field === "cashInHand" ? cashInHandOf(r) : isManual(field) ? num(r.manual[field as ManualField]) : r.values[field] ?? 0);

  const canEditEnvelope = access.canItem(ReconPage.ManualEntries, ReconAccess.Edit, "2");
  const adjCell = (r: ReconRow, field: string, className?: string) => {
    const adjustment = r.adj?.[field] ?? 0;
    const showAdj = !isManual(field);
    const labels = !showAdj ? (splits[`${mode}#${r.key}`]?.[field]?.lines ?? []).filter((l) => num(l.amount)).map((l) => ({ name: field === "chargeback" ? (employees?.get(l.ntid.toLowerCase()) ?? (l.ntid ? "Employee" : "")) : field === "expense" ? adjustmentTypes.find((t) => String(t.id) === l.typeId)?.name ?? "" : "", amount: num(l.amount) })).filter((l) => l.name) : [];
    const manualNote = !showAdj && num(r.manual[field as ManualField]) ? (labels.length ? `${labels[0].name}${labels.length > 1 ? ` +${labels.length - 1}` : ""}` : "Manual") : "";
    const files = field === "envelope" ? (envelopes.get(r.key) ?? []).reduce((s, e) => s + attachmentKeys(e).length, 0) : 0;
    return (
      <td className={cn(td, "cursor-pointer hover:bg-primary/10", className)} onClick={(e) => { e.stopPropagation(); openPanel(r.key, field); }}>
        <div className={cn("inline-flex items-center gap-1", (showAdj ? adjustment : manualNote) && "font-semibold text-amber-700 dark:text-amber-400")}>
          {money(cellValue(r, field))}
          {files > 0 && <button type="button" title="View attachments" onClick={(e) => { e.stopPropagation(); setAttachKey(r.key); }} className="inline-flex cursor-pointer items-center text-[11px] font-medium text-primary hover:underline"><Paperclip className="h-3 w-3" />{files}</button>}
        </div>
        {manualNote ? <div className="max-w-[9rem] truncate text-[10px] font-normal text-muted-foreground" title={labels.map((l) => `${l.name} · ${money(l.amount)}`).join("\n") || undefined}>{manualNote}</div> : showAdj && adjustment ? <div className="text-[10px] font-normal text-muted-foreground">Upl {money(round2(cellValue(r, field) - adjustment))} · Adj {money(adjustment)}</div> : null}
      </td>
    );
  };

  const manualCell = (r: ReconRow, field: ManualField) => adjCell(r, field, "bg-amber-50 text-center dark:bg-amber-500/10");

  const panelRow = panel ? displayRows.find((r) => r.key === panel.key) : undefined;
  const panelOriginal = panel ? rows.find((r) => r.key === panel.key) : undefined;
  const splitTypes = adjustmentTypes;
  const panelFields = salesReconFields(mode, view);
  const panelIncoming = panel ? Object.entries(splits).flatMap(([splitKey, fields]) => {
    const [splitMode, rowKey] = splitKey.split("#");
    if (splitMode !== mode || rowKey === panel.key) return [];
    return Object.entries(fields).flatMap(([field, split]) => split.lines.filter((l) => !l.mode && `${l.storeCode}|${l.date}` === panel.key).map((l) => ({ label: panelFields.find(([f]) => f === field)?.[1] ?? field, from: rowKey.replace("|", " · "), amount: num(l.amount), type: splitTypes.find((t) => String(t.id) === l.typeId)?.name ?? "", goKey: rowKey, goMode: mode, remove: access.can(pageId, ReconAccess.Edit, FIELD_TYPE_IDS[field]) && !isDateLocked(locks, FIELD_TYPE_IDS[field], rowKey.split("|")[1]) ? () => removeIncoming(rowKey, field, l) : undefined })));
  }).concat(transfers.filter((t) => t.key === panel.key).map((t) => ({ label: panelFields.find(([f]) => f === t.field)?.[1] ?? t.field, from: `${otherModeOf(mode)} ${t.from}`, amount: t.amount, type: splitTypes.find((x) => String(x.id) === t.typeId)?.name ?? "", goKey: t.from.replace(" · ", "|"), goMode: otherModeOf(mode), remove: undefined }))) : [];

  const previewSplit = (field: string, lines: SplitLine[]) => {
    if (!panel || !panelOriginal) return [];
    const splitKey = `${mode}#${panel.key}`;
    const keys = new Set([panel.key, ...[...lines, ...(splits[splitKey]?.[field]?.lines ?? [])].filter((l) => !l.mode).map((l) => `${l.storeCode}|${l.date}`)]);
    const next = { ...splits, [splitKey]: { ...splits[splitKey], [field]: { base: cellValue(panelOriginal, field), lines, remarks: "" } } };
    const pick = (r: ReconRow) => (view === "Verified" ? { difference: r.bankDifference, status: r.bankStatus } : { difference: r.difference, status: r.cashStatus });
    const current = adjustRows(rows.filter((r) => keys.has(r.key)), next, mode, transfers).map((after) => {
      const before = displayRows.find((r) => r.key === after.key) ?? after;
      return { label: `${after.storeCode} · ${after.salesDate}`, before: pick(before), after: pick(after) };
    });
    const loaded = new Set(rows.map((r) => r.key));
    const outside = Object.entries(months).flatMap(([, data]) => {
      const monthRows = data.rows.filter((r) => keys.has(r.key) && !loaded.has(r.key));
      if (!monthRows.length) return [];
      const before = adjustRows(monthRows, data.splits, mode, data.transfers);
      const nextSplits = { ...data.splits, [splitKey]: { ...data.splits[splitKey], [field]: next[splitKey][field] } };
      return adjustRows(monthRows, nextSplits, mode, data.transfers).map((after, i) => ({ label: `${after.storeCode} · ${after.salesDate}`, before: pick(before[i]), after: pick(after) }));
    });
    const otherKeys = new Set([...lines, ...(splits[splitKey]?.[field]?.lines ?? [])].filter((l) => l.mode).map((l) => `${l.storeCode}|${l.date}`));
    const otherLoaded = new Set(other.rows.map((r) => r.key));
    const otherPreview = (otherRows: ReconRow[], otherSplits: Splits, beforeSplits: Splits) => {
      const afterSplits = { ...beforeSplits, [splitKey]: { ...beforeSplits[splitKey], [field]: next[splitKey][field] } };
      const before = adjustRows(otherRows, otherSplits, otherModeOf(mode), splitTransfers(beforeSplits));
      return adjustRows(otherRows, otherSplits, otherModeOf(mode), splitTransfers(afterSplits)).map((after, i) => ({ label: `${otherModeOf(mode)} · ${after.storeCode} · ${after.salesDate}`, before: pick(before[i]), after: pick(after) }));
    };
    const otherInRange = otherPreview(other.rows.filter((r) => otherKeys.has(r.key)), other.splits, splits);
    const otherOutside = Object.values(months).flatMap((data) => otherPreview(data.otherRows.filter((r) => otherKeys.has(r.key) && !otherLoaded.has(r.key)), data.otherSplits, data.splits));
    return [...current, ...outside, ...otherInRange, ...otherOutside];
  };

  const storesOn = async (date: string): Promise<[string, string][]> => {
    const [year, month] = date.split("-").map(Number);
    const from = `${date.slice(0, 7)}-01`;
    const to = formatApiDate(new Date(year, month, 0));
    const cacheKey = `${from}|${to}`;
    if (!reconCache.current.has(cacheKey)) reconCache.current.set(cacheKey, reconAdminService.getRecords(RECON_API_PATHS.getRecon, from, to));
    if (!rows.some((r) => r.salesDate === date) && !monthLoads.current.has(cacheKey)) {
      monthLoads.current.add(cacheKey);
      setMonthsLoading((n) => n + 1);
      Promise.all([reconCache.current.get(cacheKey)!, reconAdminService.getReconManualAdjustments(mode, from, to), reconAdminService.getReconAdjustmentDetails(mode, from, to), reconAdminService.getReconAdjustmentDetails(otherModeOf(mode), from, to), reconAdminService.getReconManualAdjustments(otherModeOf(mode), from, to)])
        .then(([monthRecords, adjustments, details, otherDetails, otherAdjustments]) => setMonths((prev) => ({ ...prev, [cacheKey]: { rows: baseRows(monthRecords, adjustments, mode), splits: toSplits(details, mode), transfers: toTransfers(otherDetails, mode), otherRows: baseRows(monthRecords, otherAdjustments, otherModeOf(mode)), otherSplits: toSplits(otherDetails, otherModeOf(mode)) } })))
        .catch(() => monthLoads.current.delete(cacheKey))
        .finally(() => setMonthsLoading((n) => n - 1));
    }
    const records = await reconCache.current.get(cacheKey)!;
    return records.filter((r) => String(r.salesDate).slice(0, 10) === date).map((r) => [String(r.storeCode), r.address ? `${r.storeCode} - ${r.address}` : String(r.storeCode)] as [string, string]).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  };

  const detailLines = (field: string, lines: SplitLine[]) => lines.map((l) => ({ targetStoreCode: l.storeCode, targetDate: l.date, targetReconTypeId: l.mode ? RECON_TYPE_IDS[l.mode as Mode] : null, targetFieldTypeId: l.mode ? FIELD_TYPE_IDS[l.field || field] : null, amount: num(l.amount), adjustmentTypeId: l.typeId ? Number(l.typeId) : 0, ntid: l.ntid || null }));

  const removeIncoming = async (rowKey: string, field: string, line: SplitLine) => {
    const splitKey = `${mode}#${rowKey}`;
    const split = splits[splitKey]?.[field];
    if (!split) return;
    const [storeCode, salesDate] = rowKey.split("|");
    const rest = split.lines.filter((l) => l !== line);
    const keptIndex = rest.findIndex((l) => !l.mode && l.storeCode === storeCode && l.date === salesDate);
    const lines = rest.length === 0 ? [] : keptIndex >= 0 ? rest.map((l, i) => (i === keptIndex ? { ...l, amount: String(round2(num(l.amount) + num(line.amount))) } : l)) : [...rest, { amount: line.amount, storeCode, date: salesDate, typeId: "", ntid: "", mode: "", field: "" }];
    try {
      const message = await reconAdminService.saveReconAdjustmentDetails({ reconType: mode, storeCode, salesDate, field, baseAmount: lines.length ? split.base : 0, remarks: lines.length ? split.remarks || null : null, lines: detailLines(field, lines) });
      setSplits((prev) => {
        const fields = { ...prev[splitKey] };
        if (lines.length) fields[field] = { ...split, lines };
        else delete fields[field];
        return { ...prev, [splitKey]: fields };
      });
      toast.success(message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove.");
    }
  };

  const saveSplit = async (field: string, split: Split | null) => {
    if (!panel || !panelRow) return false;
    const splitKey = `${mode}#${panel.key}`;
    try {
      const message = await reconAdminService.saveReconAdjustmentDetails({ reconType: mode, storeCode: panelRow.storeCode, salesDate: panelRow.salesDate, field, baseAmount: split?.base ?? 0, remarks: split?.remarks || null, lines: detailLines(field, split?.lines ?? []) });
      setSplits((prev) => {
        const fields = { ...prev[splitKey] };
        if (split) fields[field] = split;
        else delete fields[field];
        return { ...prev, [splitKey]: fields };
      });
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save adjustment.");
      return false;
    }
  };

  const entryOriginals = useRef<ReconManualEntry[]>([]);
  const entryValue = (field: string, e: { amount?: number | null; actualAmount?: number | null }) => num(field === "envelope" ? e.actualAmount ?? e.amount : e.amount);

  const loadManualEntries = async (field: string): Promise<EntryRow[]> => {
    if (!panelRow) return [];
    const list = (await reconAdminService.getManualEntries(MANUAL_ENTRY_TYPES[field], panelRow.salesDate, panelRow.salesDate)).filter((e) => String(e.storeCode ?? "").trim().toUpperCase() === panelRow.storeCode.toUpperCase());
    entryOriginals.current = list.slice(0, 1);
    return list.slice(0, 1).map((e) => ({ id: e.id, amount: e.amount != null ? String(e.amount) : "", remarks: e.remarks ?? "" }));
  };

  const saveManualEntries = async (field: string, _original: EntryRow[], entryRows: EntryRow[]) => {
    if (!panelRow) return false;
    const originals = entryOriginals.current;
    const kept = entryRows.filter((r) => r.id && r.amount.trim());
    const keptIds = new Set(kept.map((r) => r.id));
    const removed = originals.filter((e) => !keptIds.has(e.id));
    const changed = kept.map((r) => ({ r, e: originals.find((x) => x.id === r.id)! })).filter(({ r, e }) => num(r.amount) !== num(e.amount) || r.remarks.trim() !== (e.remarks ?? ""));
    const added = entryRows.filter((r) => !r.id && num(r.amount));
    if (!removed.length && !changed.length && !added.length) return true;
    try {
      await Promise.all([
        ...removed.map((e) => reconAdminService.deleteManualEntry(e.id)),
        ...changed.map(({ r, e }) => reconAdminService.updateManualEntry(e.id, { ...e, amount: num(r.amount), remarks: r.remarks.trim() || null })),
        ...added.map((r) => reconAdminService.addManualEntry({ entryType: MANUAL_ENTRY_TYPES[field], entryDate: panelRow.salesDate, storeCode: panelRow.storeCode, market: panelRow.market, amount: num(r.amount), remarks: r.remarks.trim() || null })),
      ]);
      const before = originals.reduce((s, e) => s + entryValue(field, e), 0);
      const after = kept.reduce((s, r) => { const e = originals.find((x) => x.id === r.id)!; return s + entryValue(field, { ...e, amount: num(r.amount) }); }, 0) + added.reduce((s, r) => s + num(r.amount), 0);
      const delta = round2(after - before);
      toast.success("Manual Entries updated.");
      reconCache.current.clear();
      setRows((prev) => prev.map((r) => (r.key !== panelRow.key ? r : calculate(field === "expense" ? { ...r, manual: { ...r.manual, expense: String(round2(num(r.manual.expense) + delta)) } } : { ...r, values: { ...r.values, [field]: round2((r.values[field] ?? 0) + delta) } }, mode))));
      if (field === "envelope") void loadEnvelopes();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save entries.");
      return false;
    }
  };

  const saveTolerance = async () => {
    const value = Number(toleranceDraft);
    if (!toleranceDraft || Number.isNaN(value) || value < 0 || value > 1000) {
      toast.error("Enter an amount between 0 and 1000.");
      return;
    }
    setToleranceSaving(true);
    try {
      await reconAdminService.saveReconSetting(SMALL_BALANCE_SETTING, value);
      TOLERANCE = value;
      setTolerance(value);
      setRows((prev) => prev.map((r) => calculate(r, mode)));
      setOther((prev) => ({ ...prev, rows: prev.rows.map((r) => calculate(r, otherModeOf(mode))) }));
      setMonths({});
      monthLoads.current.clear();
      setToleranceDraft(null);
      toast.success(`Small Balance limit set to ±$${value}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save setting.");
    } finally {
      setToleranceSaving(false);
    }
  };

  const addAdjustmentType = async (name: string, fieldTypeId: number) => {
    const added = await reconAdminService.addAdjustmentType(name, fieldTypeId);
    setAdjustmentTypes((prev) => [...prev, added]);
    return added;
  };

  const updateAdjustmentType = async (id: number, name: string) => {
    const updated = await reconAdminService.updateAdjustmentType(id, name);
    setAdjustmentTypes((prev) => prev.map((t) => (t.id === id ? updated : t)));
  };

  const deleteAdjustmentType = async (id: number) => {
    await reconAdminService.deleteAdjustmentType(id);
    setAdjustmentTypes((prev) => prev.filter((t) => t.id !== id));
  };

  const sourceBanks = config.banks.filter(([key]) => !config.handGroup.includes(key));
  const handBanks = config.banks.filter(([key]) => config.handGroup.includes(key));
  const storeCell = (r: ReconRow) => {
    const note = moveNote(r);
    return (
      <td className={cn(td, fixStore, "text-left font-medium", note && "bg-violet-100 dark:bg-violet-900")} title={note ? `${r.address}\n\nMachine moved:\n${note}` : r.address}>
        <span className="inline-flex items-center gap-1">{r.storeCode}{note && <ArrowLeftRight className="h-3 w-3 shrink-0 text-violet-600 dark:text-violet-400" />}</span>
      </td>
    );
  };
  const visibleHandBanks = handBanks.filter(([, bankKey]) => shown(handBankId(bankKey)));
  const showSourceBankCol = shown("sourceBank");
  const showHandSourceCol = config.handGroup.length > 0 && shown("handSource");
  const showBankCol = shown("bank");
  const showCashInHandCol = config.cashInHand && shown("cashInHand");
  const sumOf = (value: (r: ReconRow) => number) => money(round2(visibleRows.reduce((s, r) => s + value(r), 0)));
  const sumTd = cn(td, "bg-muted font-semibold");
  const sumLabel = <td colSpan={3} className={cn(sumTd, "sticky left-0 z-[2] text-left shadow-[2px_0_0_hsl(var(--border))]")}>Total ({visibleRows.length})</td>;

  const verifiedSum = (
    <tr>
      {sumLabel}
      {showSourceBankCol && <td className={sumTd}>{sumOf((r) => r.sourceBank)}</td>}
      {showSourceBankCol && showBankSource && sourceBanks.map(([key]) => (
        <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
      ))}
      {showHandSourceCol && <td className={sumTd}>{sumOf((r) => r.handSource)}</td>}
      {showHandSourceCol && showSourceHand && config.handGroup.map((key) => (
        <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
      ))}
      {showBankCol && <td className={sumTd}>{sumOf((r) => r.bank)}</td>}
      {showBankCol && showBanks && sourceBanks.map(([, bankKey]) => (
        <td key={bankKey} className={sumTd}>{sumOf((r) => r.values[bankKey])}</td>
      ))}
      {visibleHandBanks.map(([, bankKey]) => (
        <td key={bankKey} className={sumTd}>{sumOf((r) => r.values[bankKey])}</td>
      ))}
      {showCashInHandCol && <td className={sumTd}>{sumOf((r) => cashInHandOf(r))}</td>}
      <td className={sumTd}>{sumOf((r) => r.bankTotal)}</td>
      <td className={sumTd}>{sumOf((r) => r.bankDifference)}</td>
      <td className={sumTd} />
    </tr>
  );

  const reconciledSum = (
    <tr>
      {sumLabel}
      {config.salesParts.slice(1).filter(([key]) => shown(key)).map(([key]) => (
        <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
      ))}
      {shown(salesKey) && <td className={sumTd}>{sumOf((r) => r.values[salesKey])}</td>}
      {showDsiCol && <td className={sumTd}>{sumOf((r) => r.values.dsiSales ?? 0)}</td>}
      {sourceGroups.filter((g) => shown(groupId(g.label))).map((g) => (
        <Fragment key={g.label}>
          <td className={sumTd}>{sumOf((r) => g.sources.reduce((s, [key]) => s + r.values[key], 0))}</td>
          {g.open && g.sources.map(([key]) => (
            <td key={key} className={sumTd}>{sumOf((r) => r.values[key])}</td>
          ))}
        </Fragment>
      ))}
      {shown("adjustments") && <td className={cn(sumTd, "text-center")}>{sumOf((r) => sortValue(r, "totalAdj"))}</td>}
      {showAdjCol("smallBalance") && <td className={sumTd}>{sumOf((r) => r.smallBalance)}</td>}
      {manualLabels.filter(([, field]) => showAdjCol(field)).map(([, field]) => (
        <td key={field} className={cn(sumTd, "text-center")}>{sumOf((r) => num(r.manual[field]))}</td>
      ))}
      {showAdjCol(OTHER) && <td className={cn(sumTd, "text-center")}>{sumOf((r) => num(r.values[OTHER]))}</td>}
      <td className={sumTd}>{sumOf((r) => r.total)}</td>
      <td className={sumTd}>{sumOf((r) => r.difference)}</td>
      <td className={sumTd} />
      <td className={sumTd} />
    </tr>
  );

  const canReset = !!sort || movedOnly || cashFilter !== "all" || bankFilter !== "all" || hiddenCount > 0 || marketFilter.length > 0 || storeFilter.length > 0;
  const resetView = () => {
    setSort(null);
    setMovedOnly(false);
    setCashFilter("all");
    setBankFilter("all");
    setMarketFilter([]);
    setStoreFilter([]);
    saveHidden([]);
  };

  const sortBtn = (key: string) => {
    const active = sort?.key === key;
    const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
    return (
      <button type="button" title={!active ? "Sort highest to lowest" : sort.desc ? "Sort lowest to highest" : "Clear sort"} onClick={(e) => { e.stopPropagation(); setSort(!active ? { key, desc: true } : sort.desc ? { key, desc: false } : null); }} className={cn("ml-1 inline-flex cursor-pointer align-middle hover:text-primary", active ? "text-primary" : "text-muted-foreground/60")}>
        <Icon className="h-3.5 w-3.5" />
      </button>
    );
  };

  const reportIcon = (field: string) => (
    <button type="button" title="Report" onClick={(e) => { e.stopPropagation(); setReport(field); }} className="ml-1 inline-flex cursor-pointer align-middle text-muted-foreground hover:text-primary"><FileText className="h-3.5 w-3.5" /></button>
  );

  const typeName = (id: string) => splitTypes.find((t) => String(t.id) === id)?.name ?? "";
  const scopedKeys = new Set(scopedRows.map((r) => r.key));
  const otherMode = otherModeOf(mode);
  const fieldLabel = (field: string) => sendFields(mode).find(([f]) => f === field)?.[1] ?? field;
  const buildReport = (field: string, keys: Set<string>, names: Map<string, string> | null): ReportRow[] => field === "smallBalance" ? visibleRows.filter((r) => r.smallBalance).map((r) => ({ salesDate: r.salesDate, storeCode: r.storeCode, amount: r.smallBalance, type: `Auto (±$${TOLERANCE})`, ntid: "", employee: "", moved: "", remarks: "" })) : [
    ...Object.entries(splits).flatMap(([splitKey, fields]) => {
      const [splitMode, rowKey] = splitKey.split("#");
      const split = fields[field];
      if (splitMode !== mode || !split) return [];
      return split.lines.flatMap((l) => {
        const target = `${l.storeCode}|${l.date}`;
        const row = (key: string, amount: number, moved: string) => ({ key, salesDate: key.split("|")[1], storeCode: key.split("|")[0], amount, type: typeName(l.typeId), ntid: l.ntid, employee: names?.get(l.ntid.toLowerCase()) ?? "", moved, remarks: split.remarks });
        if (l.mode) return [row(rowKey, -num(l.amount), `to ${otherMode} ${target.replace("|", " · ")} · ${fieldLabel(l.field)}`)];
        if (target === rowKey) return [row(target, num(l.amount), "")];
        return [row(target, num(l.amount), `from ${rowKey.replace("|", " · ")}`), ...(field === OTHER ? [row(rowKey, -num(l.amount), `to ${target.replace("|", " · ")}`)] : [])];
      });
    }),
    ...transfers.filter((t) => t.field === field).map((t) => ({ key: t.key, salesDate: t.key.split("|")[1], storeCode: t.key.split("|")[0], amount: t.amount, type: typeName(t.typeId), ntid: "", employee: "", moved: `from ${otherMode} ${t.from}`, remarks: "" })),
  ].filter((r) => keys.has(r.key)).map(({ key: _key, ...r }) => r).sort((a, b) => a.salesDate.localeCompare(b.salesDate) || a.storeCode.localeCompare(b.storeCode, undefined, { numeric: true }));
  const reportRows: ReportRow[] = report ? buildReport(report, scopedKeys, employees) : [];

  const exportDetails = async () => {
    const names = employees ?? await usersService.getAll().then((res) => new Map((res.data ?? []).map((u) => [u.email.toLowerCase(), u.fullName]))).catch(() => new Map<string, string>());
    if (!employees) setEmployees(names);
    const keys = new Set(visibleRows.map((r) => r.key));
    const fieldHide: Record<string, string> = Object.fromEntries(sourceGroups.flatMap((g) => g.sources.map(([key]) => [key, groupId(g.label)])));
    const fields: [string, string][] = [...salesReconFields(mode, "Reconciled"), ...salesReconFields(mode, "Verified")].filter(([field], i, all) => all.findIndex(([f]) => f === field) === i);
    return [["smallBalance", "Small Balance"] as [string, string], ...fields].filter(([field]) => !hidden.has(fieldHide[field] ?? field)).flatMap(([field, label]) => buildReport(field, keys, names).map((r) => ({ column: label, ...r })));
  };

  useEffect(() => {
    if (!report || employees) return;
    usersService.getAll().then((res) => setEmployees(new Map((res.data ?? []).map((u) => [u.email.toLowerCase(), u.fullName])))).catch(() => setEmployees(new Map()));
  }, [report, employees]);

  const verifiedHead = (
    <>
      {showSourceBankCol && <th className={cn(th, salmon, "text-center")}>{toggle(showBankSource, () => setShowBankSource(!showBankSource), "Source Bank")}{sortBtn("sourceBank")}</th>}
      {showSourceBankCol && showBankSource && sourceBanks.map(([key]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)}{sortBtn(key)}</th>
      ))}
      {showHandSourceCol && <th className={cn(th, salmon, "text-center")}>{toggle(showSourceHand, () => setShowSourceHand(!showSourceHand), "Source Cash in Hand")}{sortBtn("handSource")}</th>}
      {showHandSourceCol && showSourceHand && config.handGroup.map((key) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)}{sortBtn(key)}</th>
      ))}
      {showBankCol && <th className={cn(th, salmon, "text-center")}>{toggle(showBanks, () => setShowBanks(!showBanks), "bank")}{sortBtn("bank")}</th>}
      {showBankCol && showBanks && sourceBanks.map(([key, bankKey]) => (
        <th key={key} className={cn(th, blue, "text-center")}>{sourceLabel(key)} Bank{sortBtn(bankKey)}</th>
      ))}
      {visibleHandBanks.map(([key, bankKey]) => (
        <th key={key} className={cn(th, salmon, "text-center")}>{sourceLabel(key)} Bank{sortBtn(bankKey)}</th>
      ))}
      {showCashInHandCol && <th className={cn(th, salmon, "text-center")}>Cash in Hand{sortBtn("cashInHand")}</th>}
      <th className={cn(th, "border-2 border-foreground/70 text-center")}>TOTAL{sortBtn("bankTotal")}</th>
      <th className={cn(th, "text-center")}>Difference{sortBtn("bankDifference")}</th>
      <th className={cn(th, "text-center")}>{statusFilter("Status", bankFilter, setBankFilter, BANK_STATUSES, "bankStatus")}</th>
    </>
  );

  const verifiedCells = (r: ReconRow) => (
    <>
      {showSourceBankCol && <td className={td}>{money(r.sourceBank)}</td>}
      {showSourceBankCol && showBankSource && sourceBanks.map(([key]) => (
        <td key={key} className={cn(td, "bg-sky-50/50 dark:bg-sky-500/5")}>{money(r.values[key])}</td>
      ))}
      {showHandSourceCol && <td className={td}>{money(r.handSource)}</td>}
      {showHandSourceCol && showSourceHand && config.handGroup.map((key) => (
        <Fragment key={key}>{adjCell(r, key, "bg-sky-50/50 dark:bg-sky-500/5")}</Fragment>
      ))}
      {showBankCol && <td className={td}>{money(r.bank)}</td>}
      {showBankCol && showBanks && sourceBanks.map(([, bankKey]) => (
        <Fragment key={bankKey}>{adjCell(r, bankKey, "bg-sky-50/50 dark:bg-sky-500/5")}</Fragment>
      ))}
      {visibleHandBanks.map(([, bankKey]) => (
        <Fragment key={bankKey}>{adjCell(r, bankKey)}</Fragment>
      ))}
      {showCashInHandCol && manualCell(r, "cashInHand")}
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
            {toleranceDraft === null ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                ±${tolerance} goes to Small Balance automatically
                {access.canItem(ReconPage.Settings, ReconAccess.Edit, String(SMALL_BALANCE_SETTING)) && <button type="button" title="Change Small Balance limit" onClick={() => setToleranceDraft(String(tolerance))} className="cursor-pointer text-muted-foreground hover:text-primary"><Pencil className="h-3.5 w-3.5" /></button>}
              </p>
            ) : (
              <form className="flex items-center gap-1.5 text-sm text-muted-foreground" onSubmit={(e) => { e.preventDefault(); void saveTolerance(); }}>
                ± $
                <Input type="number" min={0} step="0.01" autoFocus value={toleranceDraft} onChange={(e) => setToleranceDraft(e.target.value)} className="h-7 w-20 px-2 text-sm" />
                goes to Small Balance
                <Button type="submit" size="sm" className="h-7 px-2.5" disabled={toleranceSaving}>{toleranceSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save"}</Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2" disabled={toleranceSaving} onClick={() => setToleranceDraft(null)}>Cancel</Button>
              </form>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleExport()} disabled={visibleRows.length === 0 || exporting}>
            {exporting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />} Export Excel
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
            {(canView("Cash", "Reconciled") || canView("Cash", "Verified")) && <TabsTrigger value="Cash" className={tabTrigger}><Banknote className="h-4 w-4" /> Cash</TabsTrigger>}
            {(canView("Card", "Reconciled") || canView("Card", "Verified")) && <TabsTrigger value="Card" className={tabTrigger}><CreditCard className="h-4 w-4" /> Card</TabsTrigger>}
          </TabsList>
        </Tabs>
        <Tabs value={view} onValueChange={(value) => setView(value as SalesReconView)}>
          <TabsList className={tabList}>
            {canView(mode, "Reconciled") && <TabsTrigger value="Reconciled" className={tabTrigger}><Scale className="h-4 w-4" /> Reconciled</TabsTrigger>}
            {canView(mode, "Verified") && <TabsTrigger value="Verified" className={tabTrigger}><BadgeCheck className="h-4 w-4" /> Verified Report</TabsTrigger>}
          </TabsList>
        </Tabs>
      </div>

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <ReconDateFilter value={dateRange} onSubmit={(range) => { reconCache.current.clear(); setCashFilter("all"); setBankFilter("all"); setMovedOnly(false); setSort(null); setPage(0); setDateRange(range); }} loading={loading} />
        <Popover open={marketPickerOpen} onOpenChange={setMarketPickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" role="combobox" className="flex h-9 w-52 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <span className={cn("truncate", marketFilter.length === 0 && "text-muted-foreground")}>{marketFilter.length === 0 ? "All markets" : marketFilter.length <= 2 ? marketFilter.join(", ") : `${marketFilter.length} markets`}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-60 p-0" align="start">
            <Command>
              <CommandInput placeholder="Search market..." />
              <CommandList className="max-h-72">
                <CommandEmpty>No market found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="All markets" onSelect={() => { setMarketFilter([]); setStoreFilter([]); }}>
                    <Checkbox checked={marketFilter.length === 0} className="pointer-events-none mr-2" />
                    All markets
                  </CommandItem>
                  {[...marketOptions].sort((a, b) => Number(marketFilter.includes(b)) - Number(marketFilter.includes(a))).map((market) => (
                    <CommandItem key={market} value={market} onSelect={() => { setMarketFilter((prev) => (prev.includes(market) ? prev.filter((m) => m !== market) : [...prev, market])); setStoreFilter([]); }}>
                      <Checkbox checked={marketFilter.includes(market)} className="pointer-events-none mr-2" />
                      {market}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Popover open={storePickerOpen} onOpenChange={setStorePickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" role="combobox" className="flex h-9 w-64 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <span className={cn("truncate", storeFilter.length === 0 && "text-muted-foreground")}>{storeFilter.length === 0 ? "All stores" : storeFilter.length === 1 ? storeOptions.find(([store]) => store === storeFilter[0])?.[1] ?? storeFilter[0] : `${storeFilter.length} stores`}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
              <CommandInput placeholder="Search Tech ID or address..." />
              <CommandList className="max-h-72">
                <CommandEmpty>No store found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="All stores" onSelect={() => setStoreFilter([])}>
                    <Checkbox checked={storeFilter.length === 0} className="pointer-events-none mr-2" />
                    All stores
                  </CommandItem>
                  {[...storeOptions].sort((a, b) => Number(storeFilter.includes(b[0])) - Number(storeFilter.includes(a[0]))).map(([store, label]) => (
                    <CommandItem key={store} value={label} onSelect={() => setStoreFilter((prev) => (prev.includes(store) ? prev.filter((s) => s !== store) : [...prev, store]))}>
                      <Checkbox checked={storeFilter.includes(store)} className="pointer-events-none mr-2" />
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
          <>
          <div ref={scrollRef} className="overflow-x-auto">
            <table ref={tableRef} className="w-full border-collapse text-sm">
              <thead className="bg-background">
                <tr>
                  <td colSpan={100} className="p-0 pb-2">
                    <div className="sticky right-0 ml-auto flex w-fit gap-1 bg-background">
                      <Button variant="outline" size="icon" title="Reset sort, filters & columns" disabled={!canReset} onClick={resetView} className={cn("h-8 w-8", canReset && "border-primary/50 text-primary")}><RotateCcw className="h-4 w-4" /></Button>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" size="icon" title="View: columns / machine moved" className={cn("relative h-8 w-8", (hiddenCount > 0 || movedOnly) && "border-primary/50 text-primary")}>
                            <Settings2 className="h-4 w-4" />
                            {(hiddenCount > 0 || movedOnly) && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{hiddenCount + (movedOnly ? 1 : 0)}</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-0" align="end">
                          <label className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm">
                            <span className="flex items-center gap-2"><ArrowLeftRight className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Only machine moved <span className="text-xs text-muted-foreground">({movedCount})</span></span>
                            <Switch checked={movedOnly} onCheckedChange={setMovedOnly} />
                          </label>
                          <div className="flex items-center justify-between border-t px-3 pb-1 pt-2.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Columns</span>
                            <button type="button" disabled={hiddenCount === 0} onClick={() => saveHidden([])} className="cursor-pointer text-xs font-medium text-primary disabled:cursor-default disabled:text-muted-foreground">Show all</button>
                          </div>
                          <div className="max-h-72 overflow-y-auto px-1 pb-2">
                            {columnOptions.map(([id, label]) => (
                              <label key={id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                                <Checkbox checked={!hidden.has(id)} onCheckedChange={() => toggleColumn(id)} />
                                {label}
                              </label>
                            ))}
                          </div>
                          <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">Hidden columns are also left out of Export Excel.</p>
                        </PopoverContent>
                      </Popover>
                      <span className="mx-2 my-1 w-px bg-border" />
                      <Button variant="outline" size="icon" className="h-8 w-8" title="Scroll left" onClick={() => scrollRef.current?.scrollBy({ left: -400, behavior: "smooth" })}><ChevronLeft className="h-4 w-4" /></Button>
                      <Button variant="outline" size="icon" className="h-8 w-8" title="Scroll right" onClick={() => scrollRef.current?.scrollBy({ left: 400, behavior: "smooth" })}><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                  </td>
                </tr>
                {view === "Verified" ? verifiedSum : reconciledSum}
                {view === "Verified" ? (
                <tr>
                  <th className={cn(th, fixDate, "text-left")}>Date</th>
                  <th className={cn(th, fixStore, "text-left")}>Store</th>
                  <th className={cn(th, fixMarket, "text-left")}>Market</th>
                  {verifiedHead}
                </tr>
                ) : (
                <tr>
                  <th className={cn(th, fixDate, "text-left")}>Date</th>
                  <th className={cn(th, fixStore, "text-left")}>Store</th>
                  <th className={cn(th, fixMarket, "text-left")}>Market</th>
                  {config.salesParts.slice(1).filter(([key]) => shown(key)).map(([key, label]) => (
                    <th key={key} className={cn(th, salmon)}>{label}{sortBtn(key)}</th>
                  ))}
                  {shown(salesKey) && <th className={cn(th, salmon)}>{config.salesParts[0][1]}{sortBtn(salesKey)}</th>}
                  {showDsiCol && <th className={cn(th, salmon)} title="From Manual Entries (DSI Sales). Added to Sale.">Other Sales{sortBtn("dsiSales")}</th>}
                  {sourceGroups.filter((g) => shown(groupId(g.label))).map((g) => (
                    <Fragment key={g.label}>
                      <th className={cn(th, blue)}>{toggle(g.open, () => g.setOpen(!g.open), g.label)}{sortBtn(groupId(g.label))}</th>
                      {g.open && g.sources.map(([key, label, bank]) => (
                        <th key={key} className={cn(th, blue, bank && "text-rose-600 dark:text-rose-400")}>{label}{sortBtn(key)}</th>
                      ))}
                    </Fragment>
                  ))}
                  {shown("adjustments") && <th className={cn(th, salmon, "text-center")}>{toggle(showAdjustments, () => setShowAdjustments(!showAdjustments), "Total Adjustments")}{sortBtn("totalAdj")}</th>}
                  {showAdjCol("smallBalance") && <th className={cn(th, salmon)}>SMALL BALANCE{reportIcon("smallBalance")}{sortBtn("smallBalance")}</th>}
                  {manualLabels.filter(([, field]) => showAdjCol(field)).map(([label, field]) => (
                    <th key={label} className={cn(th, salmon, "text-center")}>{label}{reportIcon(field)}{sortBtn(field)}</th>
                  ))}
                  {showAdjCol(OTHER) && <th className={cn(th, salmon, "text-center")}>OTHER ADJ{reportIcon(OTHER)}{sortBtn(OTHER)}</th>}
                  <th className={cn(th, "border-2 border-foreground/70")}>TOTAL{sortBtn("total")}</th>
                  <th className={th}>Difference{sortBtn("difference")}</th>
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
                  <tr key={r.key} id={`recon-row-${r.key}`} className={cn("cursor-pointer hover:bg-muted/40", moveNote(r) && "bg-violet-100 text-violet-950 dark:bg-violet-900/50 dark:text-violet-100 [&>td.sticky]:bg-violet-100 dark:[&>td.sticky]:bg-violet-900 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-violet-500", highlightKey === r.key && "bg-amber-100 outline outline-2 outline-amber-400 dark:bg-amber-500/20 [&>td.sticky]:bg-amber-100")} onClick={() => openPanel(r.key, "")}>
                    <td className={cn(td, fixDate, "text-left")}>{r.salesDate}</td>
                    {storeCell(r)}
                    <td className={cn(td, fixMarket, "text-left")} title={r.market}>{r.market || "-"}</td>
                    {verifiedCells(r)}
                  </tr>
                )) : pageRows.map((r) => (
                    <tr key={r.key} id={`recon-row-${r.key}`} className={cn("cursor-pointer hover:bg-muted/40", moveNote(r) && "bg-violet-100 text-violet-950 dark:bg-violet-900/50 dark:text-violet-100 [&>td.sticky]:bg-violet-100 dark:[&>td.sticky]:bg-violet-900 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-violet-500", highlightKey === r.key && "bg-amber-100 outline outline-2 outline-amber-400 dark:bg-amber-500/20 [&>td.sticky]:bg-amber-100")} onClick={() => openPanel(r.key, "")}>
                      <td className={cn(td, fixDate, "text-left")}>{r.salesDate}</td>
                      {storeCell(r)}
                      <td className={cn(td, fixMarket, "text-left")} title={r.market}>{r.market || "-"}</td>
                      {config.salesParts.slice(1).filter(([key]) => shown(key)).map(([key]) => (
                        <Fragment key={key}>{adjCell(r, key, "font-medium")}</Fragment>
                      ))}
                      {shown(salesKey) && <td className={cn(td, "font-medium")}>{money(r.values[salesKey])}</td>}
                      {showDsiCol && adjCell(r, "dsiSales", "font-medium")}
                      {sourceGroups.filter((g) => shown(groupId(g.label))).map((g) => (
                        <Fragment key={g.label}>
                          <td className={cn(td, "font-medium")}>{money(g.sources.reduce((s, [key]) => s + r.values[key], 0))}</td>
                          {g.open && g.sources.map(([key]) => (
                            <Fragment key={key}>{adjCell(r, key, "bg-sky-50/50 dark:bg-sky-500/5")}</Fragment>
                          ))}
                        </Fragment>
                      ))}
                      {shown("adjustments") && <td className={cn(td, "bg-amber-50 text-center font-medium dark:bg-amber-500/10")}>{money(sortValue(r, "totalAdj"))}</td>}
                      {showAdjCol("smallBalance") && <td className={td}>{money(r.smallBalance)}</td>}
                      {manualLabels.filter(([, field]) => showAdjCol(field)).map(([, field]) => (
                        <Fragment key={field}>{manualCell(r, field)}</Fragment>
                      ))}
                      {showAdjCol(OTHER) && adjCell(r, OTHER, "bg-amber-50 text-center dark:bg-amber-500/10")}
                      <td className={cn(td, "border-x-2 border-x-foreground/70 font-semibold")}>{money(r.total)}</td>
                      <td className={cn(td, "font-semibold", r.difference && "text-rose-600 dark:text-rose-400")}>{money(r.difference)}</td>
                      <td className={cn(td, "text-center")}><Status value={r.cashStatus} /></td>
                      <td className={cn(td, "text-center")}><Status value={r.bankStatus} /></td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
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

      <ReconColumnReport title={report === "smallBalance" ? "Small Balance" : report ? panelFields.find(([f]) => f === report)?.[1] ?? report : null} rows={reportRows} onClose={() => setReport(null)} />

      <ReconSplitSheet
        open={!!panelRow}
        storeCode={panelRow?.storeCode ?? ""}
        salesDate={panelRow?.salesDate ?? ""}
        initialField={panel?.field ?? ""}
        summary={panelRow ? (view === "Verified" ? [["Source", money(panelRow.source)], ["Bank TOTAL", money(panelRow.bankTotal)], ["Difference", money(panelRow.bankDifference)], ["Status", panelRow.bankStatus]] : [[config.salesLabel, money(panelRow.sales)], ["TOTAL", money(panelRow.total)], ["Difference", money(panelRow.difference)], ["Status", panelRow.cashStatus]]) : []}
        cells={panelRow && panelOriginal ? panelFields.filter(([field]) => !POPUP_HIDDEN.includes(field)).map(([field, label]) => ({ field, label, uploaded: cellValue(panelOriginal, field), adjustment: panelRow.adj?.[field] ?? 0, manual: isManual(field), free: field === OTHER || field === "envelope" || field === "dsiSales" || config.salesParts.slice(1).some(([key]) => key === field) })) : []}
        splits={panel ? splits[`${mode}#${panel.key}`] ?? {} : {}}
        incoming={panelIncoming}
        types={splitTypes}
        rowKeys={new Set(rows.map((r) => r.key))}
        storesOn={storesOn}
        mode={mode}
        sendFields={sendFields(otherMode)}
        onSave={saveSplit}
        preview={previewSplit}
        previewLoading={monthsLoading > 0}
        onAddType={addAdjustmentType}
        onUpdateType={updateAdjustmentType}
        onDeleteType={deleteAdjustmentType}
        onGoTo={goToRecord}
        entryFields={mode === "Cash" ? Object.keys(MANUAL_ENTRY_TYPES) : []}
        loadEntries={loadManualEntries}
        onSaveEntries={saveManualEntries}
        extra={panel && panelRow && mode === "Cash" ? <div className="space-y-2">{envelopes.get(panel.key)?.length ? (envelopes.get(panel.key) ?? []).map((entry) => <ReconAttachmentList key={entry.id} entry={entry} canEdit={canEditEnvelope} onChanged={loadEnvelopes} />) : <ReconAttachNew storeCode={panelRow.storeCode} salesDate={panelRow.salesDate} market={panelRow.market} canEdit={canEditEnvelope} onChanged={loadEnvelopes} />}</div> : null}
        onClose={() => setPanel(null)}
        access={{ canEdit: (field) => access.can(pageId, ReconAccess.Edit, FIELD_TYPE_IDS[field]) && !(panelRow && isDateLocked(locks, FIELD_TYPE_IDS[field], panelRow.salesDate)) }}
      />
      <ReconAttachmentsDialog title={attachKey ? attachKey.replace("|", " · ") : null} entries={attachKey ? envelopes.get(attachKey) ?? [] : []} canEdit={canEditEnvelope} onChanged={loadEnvelopes} onClose={() => setAttachKey(null)} />
    </div>
  );
}
