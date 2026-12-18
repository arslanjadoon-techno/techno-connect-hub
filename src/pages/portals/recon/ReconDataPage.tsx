import { useCallback, useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { DataTable, type Column } from "@/components/data-table";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Check, ChevronsUpDown, Download, FileSpreadsheet, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ReconAccess, ReconPage, useReconAccess } from "./useReconAccess";
import { useReconDateRange } from "./useReconDateRange";

type ColumnKind = "text" | "date" | "datetime" | "money";

interface ReconDataColumn {
  key: string;
  header: string;
  kind?: ColumnKind;
}

export interface ReconDataPageConfig {
  title: string;
  description: string;
  path: string;
  columns: ReconDataColumn[];
}

export const RECON_DATA_PAGES = {
  loomis: {
    title: "Loomis Report",
    description: "Safe transmission, validated drops, and Loomis pickup records",
    path: RECON_API_PATHS.getLoomis,
    columns: [
      { key: "businessDate", header: "Business Date", kind: "datetime" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "account", header: "Account" },
      { key: "bank", header: "Bank" },
      { key: "customer", header: "Customer" },
      { key: "location", header: "Location" },
      { key: "locationFriendlyName", header: "Location Name" },
      { key: "safe", header: "Safe" },
      { key: "safeFriendlyName", header: "Safe Name" },
      { key: "serial", header: "Serial" },
      { key: "transmittedOn", header: "Transmitted On", kind: "datetime" },
      { key: "validatedChangePurchaseManualDropsTotal", header: "Validated CP MD", kind: "money" },
      { key: "validatedManualDropsTotal", header: "Validated MD", kind: "money" },
      { key: "validatedDropsTotal", header: "Validated Drops", kind: "money" },
      { key: "validatedDropsBeforePickup", header: "VD Before Pickup", kind: "money" },
      { key: "validatedDropsAfterPickup", header: "VD After Pickup", kind: "money" },
      { key: "changePurchaseTotal", header: "Change Purchase Total", kind: "money" },
      { key: "loomisPickup", header: "Loomis Pickup", kind: "money" },
    ],
  },
  salesReport: {
    title: "Sales Report",
    description: "RTPOS sales by store and invoice date",
    path: RECON_API_PATHS.getSalesReport,
    columns: [
      { key: "invoiceDate", header: "Invoice Date", kind: "date" },
      { key: "marketId", header: "Market" },
      { key: "customerNumber", header: "Store Code" },
      { key: "company", header: "Company" },
      { key: "tangibleRevenue", header: "Tangible Rev", kind: "money" },
      { key: "serialRevenue", header: "Serial Rev", kind: "money" },
      { key: "serviceRevenue", header: "Service Rev", kind: "money" },
      { key: "paymentRevenue", header: "Payment Rev", kind: "money" },
      { key: "pettyCash", header: "Petty Cash", kind: "money" },
      { key: "totalTax", header: "Total Tax", kind: "money" },
      { key: "cashPaid", header: "Cash Paid", kind: "money" },
      { key: "creditPaid", header: "Credit Paid", kind: "money" },
      { key: "debitPaid", header: "Debit Paid", kind: "money" },
      { key: "financePaid", header: "Finance Paid", kind: "money" },
      { key: "otherPaid", header: "Other Paid", kind: "money" },
      { key: "totalRevenue", header: "Total Revenue", kind: "money" },
    ],
  },
  cardPoint: {
    title: "CardPointer Report",
    description: "Card Point transactions",
    path: RECON_API_PATHS.getCardPoint,
    columns: [
      { key: "transactionDate", header: "Date", kind: "datetime" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "location", header: "Location" },
      { key: "transactionNumber", header: "Transaction #" },
      { key: "method", header: "Method" },
      { key: "cardHolderName", header: "Name" },
      { key: "brand", header: "Brand" },
      { key: "lastFourDigits", header: "Last 4" },
      { key: "amount", header: "Amount", kind: "money" },
      { key: "authCode", header: "Auth Code" },
      { key: "status", header: "Status" },
      { key: "mid", header: "MID" },
      { key: "batch", header: "Batch" },
    ],
  },
  superior: {
    title: "Superior Report",
    description: "Superior safe sales and collections",
    path: RECON_API_PATHS.getSuperior,
    columns: [
      { key: "businessDate", header: "Business Date", kind: "date" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "storeName", header: "Store Name" },
      { key: "site", header: "Site" },
      { key: "branch", header: "Branch" },
      { key: "device", header: "Device" },
      { key: "sales", header: "Sales", kind: "money" },
      { key: "dispenses", header: "Dispenses", kind: "money" },
      { key: "refill", header: "Refill", kind: "money" },
      { key: "depositQuantity", header: "Deposit Qty" },
      { key: "fillPercentage", header: "% Fill" },
      { key: "amount", header: "Amount", kind: "money" },
      { key: "collection", header: "Collection", kind: "money" },
      { key: "containerId", header: "Container Id" },
      { key: "pickUpForecast", header: "Pick Up Forecast" },
    ],
  },
  brinks: {
    title: "Brinks Report",
    description: "Brinks safe transaction activity",
    path: RECON_API_PATHS.getBrinks,
    columns: [
      { key: "transactionDate", header: "Transaction Date", kind: "date" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "storeName", header: "Store Name" },
      { key: "siteId", header: "Site ID" },
      { key: "account", header: "Account" },
      { key: "safeId", header: "Safe ID" },
      { key: "deviceValidatedSales", header: "Device Validated Sales", kind: "money" },
      { key: "changeOrder", header: "Change Order", kind: "money" },
      { key: "manualCash", header: "Manual Cash", kind: "money" },
      { key: "manualCheck", header: "Manual Check", kind: "money" },
      { key: "deviceValidatedSubtotal", header: "Device Validated Subtotal", kind: "money" },
      { key: "salesTotal", header: "Sales Total", kind: "money" },
      { key: "accountTotal", header: "Account Total", kind: "money" },
    ],
  },
  twg: {
    title: "TWG Report",
    description: "TWG safe credits",
    path: RECON_API_PATHS.getTwg,
    columns: [
      { key: "creditDate", header: "Credit Date", kind: "date" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "location", header: "Location" },
      { key: "safe", header: "Safe" },
      { key: "closeDateTime", header: "Close Date/Time", kind: "datetime" },
      { key: "usdTotal", header: "USD Total", kind: "money" },
    ],
  },
  bank: {
    title: "Bank Statement",
    description: "Bank deposits and withdrawals",
    path: RECON_API_PATHS.getBank,
    columns: [
      { key: "postedDate", header: "Posted Date", kind: "date" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Store Code" },
      { key: "account", header: "Account" },
      { key: "type", header: "Type" },
      { key: "credit", header: "Credit", kind: "money" },
      { key: "debit", header: "Debit", kind: "money" },
      { key: "description", header: "Description" },
      { key: "status", header: "Status" },
    ],
  },
  clover: {
    title: "Clover Report",
    description: "Clover daily sales",
    path: RECON_API_PATHS.getClover,
    columns: [
      { key: "salesDate", header: "Sales Date", kind: "date" },
      { key: "storeCode", header: "Store Code" },
      { key: "storeName", header: "Store Name" },
      { key: "transactionId", header: "Transaction ID" },
      { key: "amount", header: "Amount", kind: "money" },
    ],
  },
  pioneer: {
    title: "Pioneer Report",
    description: "Pioneer transactions",
    path: RECON_API_PATHS.getPioneer,
    columns: [
      { key: "transactionDate", header: "Transaction Date", kind: "date" },
      { key: "storeCode", header: "Store Code" },
      { key: "merchantId", header: "Merchant Id" },
      { key: "txAmount", header: "TX Amount", kind: "money" },
      { key: "batchDate", header: "Batch Date" },
      { key: "chargeBack", header: "Charge Back", kind: "money" },
      { key: "returnAmount", header: "Return", kind: "money" },
      { key: "chargeTransactionDate", header: "Charge Tr Date" },
      { key: "remarks", header: "Remarks" },
    ],
  },
  batchClosing: {
    title: "Batch Closing",
    description: "Batch closing cash amounts",
    path: RECON_API_PATHS.getBatchClosing,
    columns: [
      { key: "batchDate", header: "Date", kind: "date" },
      { key: "market", header: "Market" },
      { key: "storeCode", header: "Tech ID" },
      { key: "amount", header: "Amount", kind: "money" },
    ],
  },
} satisfies Record<string, ReconDataPageConfig>;

function formatApiDate(date: Date): string {
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

function formatValue(value: unknown, kind: ColumnKind = "text"): string {
  if (value === null || value === undefined || value === "") return "";
  if (kind === "money" && typeof value === "number") return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (kind === "date") return String(value).slice(0, 10);
  if (kind === "datetime") return String(value).replace("T", " ").slice(0, 19);
  return String(value);
}

type ReconVendorKey = keyof typeof RECON_DATA_PAGES;

const FILE_TYPE_IDS: Record<ReconVendorKey, number> = { loomis: 1, cardPoint: 2, salesReport: 3, superior: 4, brinks: 5, twg: 6, bank: 7, clover: 8, pioneer: 9, batchClosing: 10 };

export default function ReconDataPage() {
  const [vendorKey, setVendorKey] = useState<ReconVendorKey>("loomis");
  const access = useReconAccess(ReconPage.VendorData, vendorKey);
  const vendorKeys = (Object.keys(RECON_DATA_PAGES) as ReconVendorKey[]).filter((key) => access.canItem(ReconPage.VendorData, ReconAccess.View, key));
  const config: ReconDataPageConfig = RECON_DATA_PAGES[vendorKey];
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [accountFilter, setAccountFilter] = useState<string[]>([]);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const { dateRange, setDateRange } = useReconDateRange();
  const [deleteCount, setDeleteCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const storeKey = config.columns.find((c) => c.header === "Store Code")?.key ?? "storeCode";

  const loadRecords = useCallback(async () => {
    if (!dateRange?.from) return;
    try {
      setLoading(true);
      const data = await reconAdminService.getRecords(config.path, formatApiDate(dateRange.from), formatApiDate(dateRange.to ?? dateRange.from));
      setRows(data.map((r) => ("isVerified" in r ? { ...r, status: r.isVerified === true ? "Verified" : r.isVerified === false ? "Unverified" : "" } : r)));
    } catch (error) {
      setRows([]);
      toast.error(error instanceof Error ? error.message : `Failed to load ${config.title}.`);
    } finally {
      setLoading(false);
    }
  }, [config, dateRange]);

  useEffect(() => {
    if (access.loaded && vendorKeys.length && !vendorKeys.includes(vendorKey)) setVendorKey(vendorKeys[0]);
  }, [access.loaded, vendorKeys.join(), vendorKey]);

  useEffect(() => {
    setSearch("");
    setMarketFilter("all");
    setStoreFilter("all");
    setStatusFilter("all");
    setAccountFilter([]);
  }, [config]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const hasMarket = config.columns.some((c) => c.key === "market");
  const marketOptions = useMemo(
    () => Array.from(new Set(rows.map((r) => String(r.market ?? "")).filter(Boolean))).sort(),
    [rows],
  );
  const storeOptions = useMemo(() => Array.from(new Set(rows.filter((r) => marketFilter === "all" || String(r.market ?? "") === marketFilter).map((r) => String(r[storeKey] ?? "").trim().toUpperCase()).filter(Boolean))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows, marketFilter, storeKey]);

  const hasAccount = config.columns.some((c) => c.key === "account");
  const accountOptions = useMemo(() => Array.from(new Set(rows.filter((r) => (marketFilter === "all" || String(r.market ?? "") === marketFilter) && (storeFilter === "all" || String(r[storeKey] ?? "").trim().toUpperCase() === storeFilter)).map((r) => String(r.account ?? "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows, marketFilter, storeFilter, storeKey]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (marketFilter !== "all" && String(row.market ?? "") !== marketFilter) return false;
      if (storeFilter !== "all" && String(row[storeKey] ?? "").trim().toUpperCase() !== storeFilter) return false;
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (accountFilter.length && !accountFilter.includes(String(row.account ?? "").trim())) return false;
      if (!q) return true;
      return config.columns.some((c) => formatValue(row[c.key], c.kind).toLowerCase().includes(q));
    });
  }, [rows, search, marketFilter, storeFilter, statusFilter, accountFilter, storeKey, config]);
  const hasStatus = config.columns.some((c) => c.key === "status");
  const statusCount = (status: string) => rows.filter((r) => r.status === status).length;

  const columns: Column<Record<string, unknown>>[] = config.columns.map((c) => ({
    key: c.key,
    header: c.header,
    className: c.kind === "money" ? "whitespace-nowrap text-right tabular-nums" : "whitespace-nowrap",
    accessor: (r) => (c.key === "status" && r.status ? <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", r.status === "Verified" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300")}>{String(r.status)}</span> : formatValue(r[c.key], c.kind) || "—"),
    sum: c.kind === "money" ? (total: number) => formatValue(total, "money") : undefined,
  }));

  const deleteFrom = dateRange?.from ? formatApiDate(dateRange.from) : "";
  const deleteTo = dateRange?.from ? formatApiDate(dateRange.to ?? dateRange.from) : "";

  const handleCheckDelete = async () => {
    if (!deleteFrom) return;
    try {
      setDeleting(true);
      const count = await reconAdminService.countFileData(FILE_TYPE_IDS[vendorKey], deleteFrom, deleteTo);
      if (count === 0) toast.info(`No ${config.title} data from ${deleteFrom} to ${deleteTo}.`);
      else setDeleteCount(count);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to check data.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      toast.success(await reconAdminService.deleteFileData(FILE_TYPE_IDS[vendorKey], deleteFrom, deleteTo));
      setDeleteCount(null);
      await loadRecords();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete data.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    const exportRows = filteredRows.map((row) => Object.fromEntries(config.columns.map((c) => [c.key, c.kind === "money" ? row[c.key] ?? "" : formatValue(row[c.key], c.kind)])));
    exportToExcel(exportRows, config.columns.map((c) => c.key), Object.fromEntries(config.columns.map((c) => [c.key, c.header])), { sheetName: config.title, fileName: config.title.replace(/\s+/g, "_") });
  };

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">{config.title}</h1>
            <p className="text-sm text-muted-foreground">{config.description}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filteredRows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => void loadRecords()} disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
          {access.remove && <Button variant="destructive" size="sm" onClick={() => void handleCheckDelete()} disabled={!deleteFrom || deleting}>
            {deleting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />} Delete
          </Button>}
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-end gap-3">
        <Select value={vendorKey} onValueChange={(value) => setVendorKey(value as ReconVendorKey)}>
          <SelectTrigger className="h-9 w-48">
            <SelectValue placeholder="Vendor" />
          </SelectTrigger>
          <SelectContent>
            {vendorKeys.map((key) => (
              <SelectItem key={key} value={key}>
                {RECON_DATA_PAGES[key].title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ReconDateFilter value={dateRange} onSubmit={setDateRange} loading={loading} />
        {hasMarket && (
          <Select value={marketFilter} onValueChange={(value) => { setMarketFilter(value); setStoreFilter("all"); setAccountFilter([]); }}>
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
        )}
        {hasStatus && (
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="Verified">Verified ({statusCount("Verified")})</SelectItem>
              <SelectItem value="Unverified">Unverified ({statusCount("Unverified")})</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Popover open={storePickerOpen} onOpenChange={setStorePickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" role="combobox" className="flex h-9 w-48 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
              <span className={cn("truncate", storeFilter === "all" && "text-muted-foreground")}>{storeFilter === "all" ? "All stores" : storeFilter}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
              <CommandInput placeholder="Search Tech ID..." />
              <CommandList className="max-h-72">
                <CommandEmpty>No store found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="All stores" onSelect={() => { setStoreFilter("all"); setAccountFilter([]); setStorePickerOpen(false); }}>
                    <Check className={cn("mr-2 h-4 w-4 shrink-0", storeFilter === "all" ? "opacity-100" : "opacity-0")} />
                    All stores
                  </CommandItem>
                  {storeOptions.map((store) => (
                    <CommandItem key={store} value={store} onSelect={() => { setStoreFilter(store); setAccountFilter([]); setStorePickerOpen(false); }}>
                      <Check className={cn("mr-2 h-4 w-4 shrink-0", storeFilter === store ? "opacity-100" : "opacity-0")} />
                      {store}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {hasAccount && (
          <Popover open={accountPickerOpen} onOpenChange={setAccountPickerOpen}>
            <PopoverTrigger asChild>
              <button type="button" role="combobox" className="flex h-9 w-48 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
                <span className={cn("truncate", accountFilter.length === 0 && "text-muted-foreground")}>{accountFilter.length === 0 ? "All accounts" : accountFilter.length === 1 ? accountFilter[0] : `${accountFilter.length} accounts`}</span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
                <CommandInput placeholder="Search account..." />
                <CommandList className="max-h-72">
                  <CommandEmpty>No account found.</CommandEmpty>
                  <CommandGroup>
                    <CommandItem value="All accounts" onSelect={() => { setAccountFilter([]); setAccountPickerOpen(false); }}>
                      <Check className={cn("mr-2 h-4 w-4 shrink-0", accountFilter.length === 0 ? "opacity-100" : "opacity-0")} />
                      All accounts
                    </CommandItem>
                    {accountOptions.map((account) => (
                      <CommandItem key={account} value={account} onSelect={() => setAccountFilter((prev) => (prev.includes(account) ? prev.filter((a) => a !== account) : [...prev, account]))}>
                        <Check className={cn("mr-2 h-4 w-4 shrink-0", accountFilter.includes(account) ? "opacity-100" : "opacity-0")} />
                        {account}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        )}
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-9 min-w-[200px] flex-1" />
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Loading...</p>
          </div>
        ) : (
          <DataTable<Record<string, unknown>>
            rows={filteredRows}
            columns={columns}
            hideSearch
            stickyHeader
            pageSize={15}
            rowKey={(row, index) => String(row.id ?? index)}
            emptyMessage="No records match the selected filters."
          />
        )}
      </Card>

      <AlertDialog open={deleteCount != null} onOpenChange={(open) => !open && setDeleteCount(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {config.title} data?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteCount} row(s) from {deleteFrom} to {deleteTo} will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void handleDelete(); }} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
