import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DateRange } from "react-day-picker";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { DataTable, type Column } from "@/components/data-table";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { ArrowRightLeft, Check, ChevronsUpDown, Download, Loader2, Pencil, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";
import { ReconPage, useReconAccess } from "./useReconAccess";

type ColumnKind = "text" | "date" | "money";

const RECON_VIEWS = {
  recon: {
    title: "Recon",
    path: RECON_API_PATHS.getRecon,
    columns: [
      { key: "salesDate", header: "Sales Date", kind: "date" },
      { key: "market", header: "Market ID" },
      { key: "storeCode", header: "Store ID" },
      { key: "address", header: "Address" },
      { key: "cashSales", header: "Cash Sales RTPOS", kind: "money" },
      { key: "loomis", header: "Loomis", kind: "money" },
      { key: "loomisBank", header: "Bank", kind: "money" },
      { key: "loomisDifference", header: "Difference", kind: "money" },
      { key: "superior", header: "Superior", kind: "money" },
      { key: "brinks", header: "Brinks", kind: "money" },
      { key: "brinksBank", header: "Bank", kind: "money" },
      { key: "brinksDifference", header: "Difference", kind: "money" },
      { key: "twg", header: "TWG", kind: "money" },
      { key: "twgBank", header: "Bank", kind: "money" },
      { key: "twgDifference", header: "Difference", kind: "money" },
      { key: "clover", header: "Clover", kind: "money" },
      { key: "cloverBank", header: "Bank", kind: "money" },
      { key: "cloverDifference", header: "Difference", kind: "money" },
      { key: "dsiSales", header: "DSI Sales", kind: "money" },
      { key: "envelope", header: "Envolope", kind: "money" },
      { key: "checks", header: "Checks", kind: "money" },
      { key: "expenses", header: "Expenses", kind: "money" },
      { key: "others", header: "Others", kind: "money" },
      { key: "cashCollected", header: "Cash Collected", kind: "money" },
      { key: "totalWithoutExpenses", header: "Total without Exp", kind: "money" },
      { key: "comparison", header: "Comparision" },
      { key: "cashVariance", header: "Cash Var", kind: "money" },
      { key: "cardSales", header: "Card Sales RTPOS", kind: "money" },
      { key: "pioneer", header: "Pioneer", kind: "money" },
      { key: "cardPoint", header: "Card Point", kind: "money" },
      { key: "cardPointBank", header: "Bank", kind: "money" },
      { key: "cardPointDifference", header: "Difference", kind: "money" },
      { key: "cardCollected", header: "Card Collected", kind: "money" },
      { key: "cardVariance", header: "Card Var", kind: "money" },
      { key: "empDeductions", header: "Emp Ded", kind: "money" },
      { key: "adjustments", header: "Adjustments", kind: "money" },
      { key: "short", header: "(Short)", kind: "money" },
      { key: "over", header: "Over", kind: "money" },
      { key: "netShortOver", header: "Net (Short)/Over", kind: "money" },
      { key: "checkTotal", header: "Check=0", kind: "money" },
      { key: "email", header: "Email" },
      { key: "remarks", header: "Remarks" },
      { key: "loomisConnected", header: "Loomis Connected" },
      { key: "shortages", header: "Shortages" },
      { key: "shortagesAbove100", header: "Shortages Above $100" },
      { key: "comment", header: "Comment" },
    ],
  },
  storeWise: {
    title: "Store Wise",
    path: RECON_API_PATHS.getStoreWise,
    columns: [
      { key: "market", header: "Market ID" },
      { key: "storeCode", header: "Store ID" },
      { key: "address", header: "Address" },
      { key: "sales", header: "Sales", kind: "money" },
      { key: "loomis", header: "Loomis", kind: "money" },
      { key: "loomisBankDifference", header: "Bank Difference", kind: "money" },
      { key: "superior", header: "Superior", kind: "money" },
      { key: "brinks", header: "Brinks", kind: "money" },
      { key: "brinksBankDifference", header: "Bank Difference", kind: "money" },
      { key: "twg", header: "TWG", kind: "money" },
      { key: "twgBankDifference", header: "Bank Difference", kind: "money" },
      { key: "clover", header: "Clover", kind: "money" },
      { key: "cloverBankDifference", header: "Bank Difference", kind: "money" },
      { key: "dsiSales", header: "DSI Sales", kind: "money" },
      { key: "envelope", header: "Envelope", kind: "money" },
      { key: "checks", header: "Checks", kind: "money" },
      { key: "pioneer", header: "Pioneer", kind: "money" },
      { key: "cardPoint", header: "Card Point", kind: "money" },
      { key: "cardPointBankDifference", header: "CP Bank Diff", kind: "money" },
      { key: "expenses", header: "Expenses", kind: "money" },
      { key: "empDeductions", header: "Emp Ded", kind: "money" },
      { key: "others", header: "Others", kind: "money" },
      { key: "adjustments", header: "Adjustments", kind: "money" },
      { key: "shortExcess", header: "(Short)/Excess", kind: "money" },
      { key: "confirmedTotal", header: "Confirmed Total", kind: "money" },
      { key: "variance", header: "Variance", kind: "money" },
      { key: "status", header: "Status" },
      { key: "loomisId", header: "Loomis ID" },
      { key: "loomisEntity", header: "Loomis Entity" },
      { key: "pioneerId", header: "Pioneer ID" },
      { key: "totalDepositDays", header: "Total No of Deposit Days" },
      { key: "depositedInBank", header: "Deposited In Bank" },
      { key: "usedForPayout", header: "Used for Payout" },
      { key: "depositedInTidel", header: "Deposited in Tidle" },
      { key: "depositDifference", header: "Deposit Difference" },
      { key: "shortagesBelow100", header: "Shortages Below $100" },
      { key: "shortagesAbove100", header: "Shortages Above $100" },
      { key: "confirmedEnvelopes", header: "Count of Confirm Envelope" },
      { key: "openEnvelopes", header: "Open Envelopes" },
    ],
  },
  cardPointBankRtpos: {
    title: "CardPoint Vendor",
    path: RECON_API_PATHS.getCardPointBankRtpos,
    columns: [
      { key: "salesDate", header: "Sales Date", kind: "date" },
      { key: "bankDate", header: "Bank Date", kind: "date" },
      { key: "storeCode", header: "Store ID" },
      { key: "cardPoint", header: "CardPoint", kind: "money" },
      { key: "bank", header: "Bank", kind: "money" },
      { key: "rtposCard", header: "RTPOS", kind: "money" },
    ],
  },
} satisfies Record<string, { title: string; path: string; columns: { key: string; header: string; kind?: ColumnKind }[] }>;

const BANK_FIELDS = [
  ["loomisBank", "Loomis Bank"],
  ["brinksBank", "Brinks Bank"],
  ["twgBank", "TWG Bank"],
  ["cloverBank", "Clover Bank"],
  ["cardPointBank", "Card Point Bank"],
] as const;

type ReconViewKey = keyof typeof RECON_VIEWS;
type ReconRow = Record<string, unknown>;

function formatApiDate(date: Date): string {
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

function getDefaultDateRange(): DateRange {
  const now = new Date();
  return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6), to: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
}

function formatValue(value: unknown, kind: ColumnKind = "text"): string {
  if (value === null || value === undefined || value === "") return "";
  if (kind === "money" && typeof value === "number") {
    const formatted = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return value < 0 ? `(${formatted})` : formatted;
  }
  if (kind === "date") return String(value).slice(0, 10);
  return String(value);
}

export default function SummaryReportPage() {
  const access = useReconAccess(ReconPage.SummaryReport);
  const [viewKey, setViewKey] = useState<ReconViewKey>("recon");
  const view = RECON_VIEWS[viewKey];
  const [rows, setRows] = useState<ReconRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => getDefaultDateRange());
  const [editRow, setEditRow] = useState<ReconRow | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const requestRef = useRef(0);

  const loadRows = useCallback(async () => {
    if (!dateRange?.from || !dateRange.to) return;
    const requestId = ++requestRef.current;
    try {
      setLoading(true);
      const data = await reconAdminService.getRecords(view.path, formatApiDate(dateRange.from), formatApiDate(dateRange.to));
      if (requestId === requestRef.current) setRows(data);
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setRows([]);
      toast.error(error instanceof Error ? error.message : "Failed to load recon.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [view, dateRange]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((r) => String(r.market ?? "")).filter(Boolean))).sort(), [rows]);
  const storeOptions = useMemo(() => Array.from(new Map(rows.filter((r) => r.storeCode && (marketFilter === "all" || String(r.market ?? "") === marketFilter)).map((r) => [String(r.storeCode), r.address ? `${r.storeCode} - ${r.address}` : String(r.storeCode)])).entries()).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })), [rows, marketFilter]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (marketFilter !== "all" && String(row.market ?? "") !== marketFilter) return false;
      if (storeFilter !== "all" && String(row.storeCode ?? "") !== storeFilter) return false;
      if (!q) return true;
      return String(row.storeCode ?? "").toLowerCase().includes(q) || String(row.remarks ?? "").toLowerCase().includes(q);
    });
  }, [rows, search, marketFilter, storeFilter]);

  const openEdit = (row: ReconRow) => {
    setEditRow(row);
    setForm({ checks: row.checks ? String(row.checks) : "", adjustments: row.adjustments ? String(row.adjustments) : "", remarks: String(row.remarks ?? ""), comment: String(row.comment ?? ""), ...Object.fromEntries(BANK_FIELDS.map(([key]) => [key, String(row[key] ?? 0)])) });
  };

  const handleSave = async () => {
    if (!editRow) return;
    try {
      setSaving(true);
      await reconAdminService.saveReconAdjustment({
        storeCode: String(editRow.storeCode),
        salesDate: String(editRow.salesDate).slice(0, 10),
        checks: form.checks === "" ? null : Number(form.checks),
        adjustments: form.adjustments === "" ? null : Number(form.adjustments),
        remarks: form.remarks.trim() || null,
        comment: form.comment.trim() || null,
        ...Object.fromEntries(BANK_FIELDS.map(([key]) => [key, form[key] !== "" && form[key] !== String(editRow[key] ?? 0) ? Number(form[key]) : null])),
      });
      toast.success("Saved successfully.");
      setEditRow(null);
      await loadRows();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const columns: Column<ReconRow>[] = [
    ...view.columns.map((c) => ({
      key: c.key,
      header: c.header,
      className: c.kind === "money" ? "whitespace-nowrap text-right tabular-nums" : "whitespace-nowrap",
      accessor: (r: ReconRow) =>
        c.key === "storeCode" && r.mappingChange ? (
          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400" title={String(r.mappingChange)}>
            {formatValue(r[c.key], c.kind)} <ArrowRightLeft className="h-3.5 w-3.5" />
          </span>
        ) : (
          formatValue(r[c.key], c.kind) || "—"
        ),
      sum: c.kind === "money" ? (total: number) => formatValue(total, "money") : undefined,
    })),
    ...(viewKey === "recon" && access.edit
      ? [{
          key: "actions",
          header: "",
          className: "whitespace-nowrap text-right",
          accessor: (r: ReconRow) => (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
              <Pencil className="h-4 w-4" />
            </Button>
          ),
        }]
      : []),
  ];

  const handleExport = () => {
    const exportRows = filteredRows.map((row) => Object.fromEntries(view.columns.map((c) => [c.key, c.kind === "money" ? row[c.key] ?? 0 : formatValue(row[c.key], c.kind)])));
    exportToExcel(exportRows, view.columns.map((c) => c.key), Object.fromEntries(view.columns.map((c) => [c.key, c.header])), { sheetName: view.title, fileName: view.title.replace(/\s+/g, "_") });
  };

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Summary Report</h1>
            <p className="text-sm text-muted-foreground">Final recon of all vendors, daily and store wise</p>
          </div>
        </div>
        <div className="flex gap-2">
          {access.export && <Button variant="outline" size="sm" onClick={handleExport} disabled={filteredRows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>}
          <Button variant="outline" size="sm" onClick={() => void loadRows()} disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-end gap-3">
        <Select value={viewKey} onValueChange={(value) => setViewKey(value as ReconViewKey)}>
          <SelectTrigger className="h-9 w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(RECON_VIEWS).map(([key, v]) => (
              <SelectItem key={key} value={key}>
                {v.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ReconDateFilter value={dateRange} onSubmit={setDateRange} loading={loading} />
        <Select value={marketFilter} onValueChange={(value) => { setMarketFilter(value); setStoreFilter("all"); }}>
          <SelectTrigger className="h-9 w-44">
            <SelectValue placeholder="Market" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All markets</SelectItem>
            {marketOptions.map((market) => (
              <SelectItem key={market} value={market}>
                {market}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Popover open={storePickerOpen} onOpenChange={setStorePickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" role="combobox" className="flex h-9 w-64 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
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
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search store, remarks..." className="h-9 min-w-[200px] flex-1" />
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Calculating recon...</p>
          </div>
        ) : (
          <DataTable<ReconRow>
            rows={filteredRows}
            columns={columns}
            hideSearch
            stickyHeader
            pageSize={20}
            rowKey={(row) => `${row.storeCode}|${row.salesDate ?? ""}`}
            rowClassName={(row) => (row.mappingChange ? "bg-amber-100 hover:bg-amber-200/70 dark:bg-amber-900/30" : undefined)}
            emptyMessage="No records for the selected filters."
          />
        )}
      </Card>

      <Dialog open={editRow != null} onOpenChange={(open) => !open && setEditRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {String(editRow?.storeCode ?? "")} - {String(editRow?.salesDate ?? "").slice(0, 10)}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Checks</Label>
              <Input type="number" step="0.01" value={form.checks} onChange={(e) => setForm({ ...form, checks: e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label>Adjustments</Label>
              <Input type="number" step="0.01" value={form.adjustments} onChange={(e) => setForm({ ...form, adjustments: e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label>Remarks</Label>
              <Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label>Comment</Label>
              <Input value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} className="h-9" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {BANK_FIELDS.map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label>{label}</Label>
                  <Input type="number" step="0.01" value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="h-9" />
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
