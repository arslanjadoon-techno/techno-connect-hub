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
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DataTable, type Column } from "@/components/data-table";
import { exportToExcel } from "@/lib/excel-export";
import { RECON_API_PATHS } from "@/lib/config";
import { reconAdminService } from "@/services/portals/recon";
import type { ReconBankDeposit, ReconManualVerify } from "@/services/portals/recon/types";
import { ReconDateFilter } from "./components/ReconDateFilter";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Ban, CheckCircle2, ChevronsUpDown, Download, FileSpreadsheet, Loader2, Pencil, RefreshCw, Trash2, Undo2, X } from "lucide-react";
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

const loomisSalesDate = (businessDate: string) => { const d = new Date(businessDate); if (d.getHours() >= 1 && d.getHours() <= 4) d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export const RECON_DATA_PAGES = {
  loomis: {
    title: "Loomis Report",
    description: "Safe transmission, validated drops, and Loomis pickup records",
    path: RECON_API_PATHS.getLoomis,
    columns: [
      { key: "businessDate", header: "Business Date", kind: "datetime" },
      { key: "salesDate", header: "Sales Date", kind: "date" },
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
      { key: "verifyStatus", header: "Bank Status" },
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
      { key: "verifyStatus", header: "Bank Status" },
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
      { key: "verifyStatus", header: "Bank Status" },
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
      { key: "verifyStatus", header: "Status" },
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

function MultiFilter({ allLabel, searchLabel, options, selected, onChange }: { allLabel: string; searchLabel: string; options: string[]; selected: string[]; onChange: (value: string[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" role="combobox" className="flex h-9 w-48 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
          <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>{selected.length === 0 ? allLabel : selected.length === 1 ? selected[0] : `${selected.length} selected`}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-0" align="start">
        <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
          <CommandInput placeholder={searchLabel} />
          <CommandList className="max-h-72">
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              <CommandItem value={`__all ${allLabel}`} onSelect={() => onChange([])}>
                <Checkbox checked={selected.length === 0} className="pointer-events-none mr-2" />
                {allLabel}
              </CommandItem>
              {[...options].sort((a, b) => Number(selected.includes(b)) - Number(selected.includes(a))).map((option) => (
                <CommandItem key={option} value={option} onSelect={() => onChange(selected.includes(option) ? selected.filter((x) => x !== option) : [...selected, option])}>
                  <Checkbox checked={selected.includes(option)} className="pointer-events-none mr-2" />
                  {option}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const FILE_TYPE_IDS: Record<ReconVendorKey, number> = { loomis: 1, cardPoint: 2, salesReport: 3, superior: 4, brinks: 5, twg: 6, bank: 7, clover: 8, pioneer: 9, batchClosing: 10 };
const VERIFY_FIELDS: Partial<Record<ReconVendorKey, { recordKey: string; date: string; amount: string }>> = {
  loomis: { recordKey: "id", date: "businessDate", amount: "validatedDropsTotal" },
  cardPoint: { recordKey: "transactionNumber", date: "transactionDate", amount: "amount" },
  twg: { recordKey: "id", date: "creditDate", amount: "usdTotal" },
  bank: { recordKey: "id", date: "postedDate", amount: "credit" },
};
const BANK_SOURCE_LABELS: Record<number, string> = { 14: "Loomis", 15: "TWG", 16: "Clover", 17: "CardPoint" };
const NON_EDITABLE_KEYS = ["market", "storeCode", "storeName", "salesDate", "verifyStatus", "id", "transactionNumber"];

export default function ReconDataPage() {
  const [vendorKey, setVendorKey] = useState<ReconVendorKey>("loomis");
  const access = useReconAccess(ReconPage.VendorData, vendorKey);
  const vendorKeys = (Object.keys(RECON_DATA_PAGES) as ReconVendorKey[]).filter((key) => access.canItem(ReconPage.VendorData, ReconAccess.View, key));
  const config: ReconDataPageConfig = RECON_DATA_PAGES[vendorKey];
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState<string[]>([]);
  const [storeFilter, setStoreFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState<string[]>([]);
  const { dateRange, setDateRange } = useReconDateRange();
  const [deleteCount, setDeleteCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [editRows, setEditRows] = useState<Record<string, unknown>[] | null>(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [editSaving, setEditSaving] = useState(false);
  const [disregarding, setDisregarding] = useState(false);
  const storeKey = config.columns.find((c) => c.header === "Store Code")?.key ?? "storeCode";

  const loadRecords = useCallback(async () => {
    if (!dateRange?.from) return;
    try {
      setLoading(true);
      setSelectedKeys([]);
      const data = await reconAdminService.getRecords(config.path, formatApiDate(dateRange.from), formatApiDate(dateRange.to ?? dateRange.from));
      setRows(data.map((r) => ({ ...r, ...("isVerified" in r ? { verifyStatus: r.isDisregarded ? "Disregarded" : r.isVerified === true ? "Verified" : r.isVerified === false ? "Unverified" : "" } : {}), ...(vendorKey === "loomis" && r.businessDate ? { salesDate: loomisSalesDate(String(r.businessDate)) } : {}) })));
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
    setMarketFilter([]);
    setStoreFilter([]);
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
  const inMarket = (r: Record<string, unknown>) => marketFilter.length === 0 || marketFilter.includes(String(r.market ?? ""));
  const inStore = (r: Record<string, unknown>) => storeFilter.length === 0 || storeFilter.includes(String(r[storeKey] ?? "").trim().toUpperCase());
  const storeOptions = useMemo(() => Array.from(new Set(rows.filter(inMarket).map((r) => String(r[storeKey] ?? "").trim().toUpperCase()).filter(Boolean))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows, marketFilter, storeKey]);

  const hasAccount = config.columns.some((c) => c.key === "account");
  const accountOptions = useMemo(() => Array.from(new Set(rows.filter((r) => inMarket(r) && inStore(r)).map((r) => String(r.account ?? "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [rows, marketFilter, storeFilter, storeKey]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (!inMarket(row) || !inStore(row)) return false;
      if (statusFilter !== "all" && row.verifyStatus !== statusFilter) return false;
      if (accountFilter.length && !accountFilter.includes(String(row.account ?? "").trim())) return false;
      if (!q) return true;
      return config.columns.some((c) => formatValue(row[c.key], c.kind).toLowerCase().includes(q));
    });
  }, [rows, search, marketFilter, storeFilter, statusFilter, accountFilter, storeKey, config]);
  const hasStatus = config.columns.some((c) => c.key === "verifyStatus");
  const statusCount = (status: string) => rows.filter((r) => r.verifyStatus === status).length;

  const [verifyRow, setVerifyRow] = useState<Record<string, unknown> | null>(null);
  const [verifyDays, setVerifyDays] = useState(30);
  const [verifyPicked, setVerifyPicked] = useState<number[]>([]);
  const [bankDeposits, setBankDeposits] = useState<ReconBankDeposit[]>([]);
  const [pickedBankIds, setPickedBankIds] = useState<number[]>([]);
  const [manualLink, setManualLink] = useState({ sourceId: 0, date: "", amount: "" });
  const [verifyMatches, setVerifyMatches] = useState<ReconManualVerify[]>([]);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyRemarks, setVerifyRemarks] = useState("");
  const [verifySaving, setVerifySaving] = useState(false);
  const verifyFields = VERIFY_FIELDS[vendorKey];
  const recordKeyOf = (r: Record<string, unknown>) => String(r[verifyFields?.recordKey ?? "id"] ?? "");

  const loadVerifyMatches = async (r: Record<string, unknown>, days: number, sourceId?: number) => {
    try {
      setVerifyLoading(true);
      setVerifyPicked([]);
      const matches = await reconAdminService.getReconManualVerifyMatch(FILE_TYPE_IDS[vendorKey], recordKeyOf(r), days, sourceId);
      const bankAmount = Number(r[verifyFields?.amount ?? ""] ?? 0);
      setVerifyMatches([...matches].sort((a, b) => Number(Math.abs((b.amount ?? 0) - bankAmount) < 0.01) - Number(Math.abs((a.amount ?? 0) - bankAmount) < 0.01)));
      setManualLink((m) => ({ ...m, sourceId: sourceId || m.sourceId || matches[0]?.sourceId || 17 }));
      setPickedBankIds([]);
      if (vendorKey !== "bank") {
        const rawAmount = matches[0]?.amount ?? 0;
        const deposits = await reconAdminService.getReconVerifyBankDeposits(FILE_TYPE_IDS[vendorKey], recordKeyOf(r), days);
        setBankDeposits([...deposits].sort((a, b) => Number(Math.abs((b.credit ?? 0) - rawAmount) < 0.01) - Number(Math.abs((a.credit ?? 0) - rawAmount) < 0.01)));
      }
    } catch (error) {
      setVerifyMatches([]);
      toast.error(error instanceof Error ? error.message : "Failed to find match.");
    } finally {
      setVerifyLoading(false);
    }
  };

  const openVerify = async (r: Record<string, unknown>) => {
    setVerifyRow(r);
    setVerifyDays(30);
    setVerifyRemarks("");
    setManualLink({ sourceId: 0, date: "", amount: "" });
    await loadVerifyMatches(r, 30);
  };

  const isBankVerify = vendorKey === "bank";
  const manualAmount = Number(manualLink.amount) || 0;
  const verifyLinks: ReconManualVerify[] = [...verifyPicked.map((i) => verifyMatches[i]), ...(manualLink.date && manualAmount > 0 ? [{ sourceId: manualLink.sourceId, storeCode: verifyMatches[0]?.storeCode ?? String(verifyRow?.[storeKey] ?? ""), salesDate: manualLink.date, amount: manualAmount }] : [])];
  const verifyPickedTotal = verifyLinks.reduce((s, m) => s + (m.amount ?? 0), 0);
  const verifyDiff = Number(verifyRow?.[verifyFields?.amount ?? ""] ?? 0) - verifyPickedTotal;
  const verifyBalanced = verifyLinks.length > 0 && Math.abs(verifyDiff) <= 5;
  const rawAmount = verifyMatches[0]?.amount ?? 0;
  const rawTotal = bankDeposits.filter((d) => pickedBankIds.includes(d.id)).reduce((s, d) => s + (d.credit ?? 0), 0) + manualAmount;
  const rawBalanced = (pickedBankIds.length > 0 || manualAmount > 0) && Math.abs(rawAmount - rawTotal) <= 5;
  const canVerify = (isBankVerify ? verifyBalanced : rawBalanced) || !!verifyRemarks.trim();

  const saveVerify = async (r: Record<string, unknown>, isVerified: boolean) => {
    try {
      setVerifySaving(true);
      toast.success(await reconAdminService.saveReconManualVerify(FILE_TYPE_IDS[vendorKey], recordKeyOf(r), verifyDays, verifyRemarks.trim(), isVerified, isVerified && isBankVerify ? verifyLinks : [], isVerified && !isBankVerify ? pickedBankIds : [], isVerified && !isBankVerify ? manualAmount : null));
      setVerifyRow(null);
      await loadRecords();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    } finally {
      setVerifySaving(false);
    }
  };

  const handleUndoVerify = (r: Record<string, unknown>) => saveVerify(r, false);

  const editKeyOf = (r: Record<string, unknown>) => String(r[vendorKey === "cardPoint" ? "transactionNumber" : "id"] ?? "");
  const editColumns = config.columns.filter((c) => !NON_EDITABLE_KEYS.includes(c.key));
  const rawText = (v: unknown) => (v == null ? "" : String(v));

  const openEdit = (list: Record<string, unknown>[]) => {
    setEditRows(list);
    setEditValues(list.length === 1 ? Object.fromEntries(editColumns.map((c) => [c.key, rawText(list[0][c.key])])) : {});
  };

  const editChanges = Object.fromEntries(Object.entries(editValues).filter(([k, v]) => (editRows?.length === 1 ? v !== rawText(editRows[0][k]) : v.trim() !== "")));

  const saveEdit = async () => {
    if (!editRows) return;
    try {
      setEditSaving(true);
      toast.success(await reconAdminService.updateFileData(FILE_TYPE_IDS[vendorKey], editRows.map(editKeyOf), editChanges));
      setEditRows(null);
      setSelectedKeys([]);
      await loadRecords();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    } finally {
      setEditSaving(false);
    }
  };

  const disregardRows = async (ids: string[]) => {
    try {
      setDisregarding(true);
      toast.success(await reconAdminService.saveReconBankDisregard(ids.map(Number)));
      setSelectedKeys([]);
      setRows((p) => p.map((r) => (ids.includes(editKeyOf(r)) ? { ...r, isDisregarded: true, isManualVerify: true, isVerified: null, verifyStatus: "Disregarded" } : r)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save.");
    } finally {
      setDisregarding(false);
    }
  };

  const columns: Column<Record<string, unknown>>[] = [
    ...(access.edit || access.remove ? [{ key: "select", header: "", className: "w-8", accessor: (r: Record<string, unknown>) => <Checkbox checked={selectedKeys.includes(editKeyOf(r))} onCheckedChange={(c) => setSelectedKeys((p) => (c ? [...p, editKeyOf(r)] : p.filter((x) => x !== editKeyOf(r))))} /> }] : []),
    ...config.columns.map((c) => ({
      key: c.key,
      header: c.header,
      className: c.kind === "money" ? "whitespace-nowrap text-right tabular-nums" : "whitespace-nowrap",
      accessor: (r: Record<string, unknown>) => (c.key === "verifyStatus" && r.verifyStatus ? (
        <span title={r.verifiedBy ? `By ${r.verifiedBy}${r.verifyRemarks ? ` · ${r.verifyRemarks}` : ""}` : undefined} className={cn("rounded px-1.5 py-0.5 text-xs font-medium", r.verifyStatus === "Verified" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : r.verifyStatus === "Disregarded" ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300")}>
          {String(r.verifyStatus)}{r.verifiedBy ? " ✎" : ""}
        </span>
      ) : formatValue(r[c.key], c.kind) || "—"),
      sum: c.kind === "money" ? (total: number) => formatValue(total, "money") : undefined,
    })),
    ...(verifyFields || access.edit ? [{
      key: "verifyAction",
      header: "Action",
      className: "whitespace-nowrap",
      accessor: (r: Record<string, unknown>) => (
        <div className="flex items-center gap-1">
          {!verifyFields ? null : r.verifyStatus === "Unverified" ? (
            <Button variant="ghost" size="icon" className="size-7 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950" title="Verify" onClick={() => void openVerify(r)}><CheckCircle2 className="size-3.5" /></Button>
          ) : r.isManualVerify ? (
            <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" title="Undo" disabled={verifySaving} onClick={() => void handleUndoVerify(r)}><Undo2 className="size-3.5" /></Button>
          ) : <span className="size-7" />}
          {access.edit && <Button variant="ghost" size="icon" className="size-7" title="Edit" onClick={() => openEdit([r])}><Pencil className="size-3.5" /></Button>}
          {access.edit && vendorKey === "bank" && (r.verifyStatus !== "Disregarded" ? <Button variant="ghost" size="icon" className="size-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950" title="Disregard" disabled={disregarding} onClick={() => void disregardRows([editKeyOf(r)])}><Ban className="size-3.5" /></Button> : <span className="size-7" />)}
        </div>
      ),
    }] : []),
  ];

  const deleteFrom = dateRange?.from ? formatApiDate(dateRange.from) : "";
  const deleteTo = dateRange?.from ? formatApiDate(dateRange.to ?? dateRange.from) : "";

  const deleteKeys = selectedKeys.length ? selectedKeys : filteredRows.map(editKeyOf);
  const deleteFilters = selectedKeys.length ? [["Selected", `${selectedKeys.length} row(s) picked in the table`]] : [["Date", `${deleteFrom} to ${deleteTo}`], ["Market", marketFilter.join(", ")], ["Status", statusFilter === "all" ? "" : statusFilter], ["Store", storeFilter.join(", ")], ["Account", accountFilter.join(", ")], ["Search", search.trim()]].filter(([, value]) => value);

  const handleCheckDelete = () => {
    if (deleteKeys.length === 0) toast.info(`No ${config.title} rows match the current filters.`);
    else setDeleteCount(deleteKeys.length);
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      toast.success(await reconAdminService.deleteFileData(FILE_TYPE_IDS[vendorKey], deleteKeys));
      setDeleteCount(null);
      setSelectedKeys([]);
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
          {access.edit && vendorKey === "bank" && selectedKeys.length > 0 && <Button variant="outline" size="sm" disabled={disregarding} onClick={() => void disregardRows(selectedKeys)}>Disregard selected ({selectedKeys.length})</Button>}
          {access.edit && selectedKeys.length > 0 && <Button variant="outline" size="sm" onClick={() => openEdit(rows.filter((r) => selectedKeys.includes(editKeyOf(r))))}>Edit selected ({selectedKeys.length})</Button>}
          {selectedKeys.length > 0 && <Button variant="outline" size="sm" onClick={() => setSelectedKeys([])}><X className="mr-1.5 h-4 w-4" /> Clear ({selectedKeys.length})</Button>}
          {access.remove && <Button variant="destructive" size="sm" onClick={() => void handleCheckDelete()} disabled={!deleteFrom || deleting}>
            {deleting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />} {selectedKeys.length ? `Delete selected (${selectedKeys.length})` : "Delete"}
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
        {hasMarket && <MultiFilter allLabel="All markets" searchLabel="Search market..." options={marketOptions} selected={marketFilter} onChange={(value) => { setMarketFilter(value); setStoreFilter([]); setAccountFilter([]); }} />}
        {hasStatus && (
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="Verified">Verified ({statusCount("Verified")})</SelectItem>
              <SelectItem value="Unverified">Unverified ({statusCount("Unverified")})</SelectItem>
              {vendorKey === "bank" && <SelectItem value="Disregarded">Disregarded ({statusCount("Disregarded")})</SelectItem>}
            </SelectContent>
          </Select>
        )}
        <MultiFilter allLabel="All stores" searchLabel="Search Tech ID..." options={storeOptions} selected={storeFilter} onChange={(value) => { setStoreFilter(value); setAccountFilter([]); }} />
        {hasAccount && <MultiFilter allLabel="All accounts" searchLabel="Search account..." options={accountOptions} selected={accountFilter} onChange={setAccountFilter} />}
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
            onRowClick={access.edit || access.remove ? (row) => setSelectedKeys((p) => (p.includes(editKeyOf(row)) ? p.filter((x) => x !== editKeyOf(row)) : [...p, editKeyOf(row)])) : undefined}
            rowClassName={(row) => (row.verifyStatus === "Disregarded" ? "bg-rose-50 text-muted-foreground hover:bg-rose-100/70 dark:bg-rose-950/30" : selectedKeys.includes(editKeyOf(row)) ? "bg-primary/10 hover:bg-primary/15" : undefined)}
            emptyMessage="No records match the selected filters."
          />
        )}
      </Card>

      <Dialog open={editRows != null} onOpenChange={(open) => !open && !editSaving && setEditRows(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit {config.title}</DialogTitle>
            <DialogDescription>{editRows?.length === 1 ? `${String(editRows[0][storeKey] ?? "—")} · ${editKeyOf(editRows[0])}` : `${editRows?.length ?? 0} rows selected. Only filled fields will change.`}</DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-auto p-1">
            {editColumns.map((c) => (
              <label key={c.key} className="space-y-1 text-sm">
                <span className="text-muted-foreground">{c.header}</span>
                <Input value={editValues[c.key] ?? ""} className={cn("h-8", editChanges[c.key] !== undefined && "border-amber-500")} onChange={(e) => setEditValues((p) => ({ ...p, [c.key]: e.target.value }))} />
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRows(null)} disabled={editSaving}>Cancel</Button>
            <Button onClick={() => void saveEdit()} disabled={editSaving || Object.keys(editChanges).length === 0}>{editSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={verifyRow != null} onOpenChange={(open) => !open && !verifySaving && setVerifyRow(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Verify</DialogTitle>
            {verifyRow && verifyFields && (
              <DialogDescription>
                {String(verifyRow[storeKey] ?? "—")} · {formatValue(verifyRow[verifyFields.date], "date")} · {formatValue(verifyRow[verifyFields.amount], "money")}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="space-y-3">
            {(
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">{isBankVerify ? "Days back" : "Days ahead"}</span>
                <select value={verifyDays} className="h-8 rounded-md border bg-background px-2" onChange={(e) => { const days = Number(e.target.value); setVerifyDays(days); if (verifyRow) void loadVerifyMatches(verifyRow, days, isBankVerify ? manualLink.sourceId || undefined : undefined); }}>
                  {[7, 15, 30, 60, 90].map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                {isBankVerify && (<>
                  <span className="ml-2 text-muted-foreground">Report</span>
                  <select value={manualLink.sourceId} className="h-8 rounded-md border bg-background px-2" onChange={(e) => { const sourceId = Number(e.target.value); setManualLink((m) => ({ ...m, sourceId })); if (verifyRow) void loadVerifyMatches(verifyRow, verifyDays, sourceId); }}>
                    {[17, 15, 14].map((id) => <option key={id} value={id}>{BANK_SOURCE_LABELS[id]}</option>)}
                  </select>
                </>)}
              </div>
            )}
            {verifyLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading pending days...</div>
            ) : isBankVerify ? (
              <div className="space-y-2 text-sm">
                <p className="font-medium">Pending days <span className="font-normal text-muted-foreground">(Sales Date)</span></p>
                <div className="max-h-72 overflow-auto rounded-md border">
                  {verifyMatches.length ? verifyMatches.map((m, i) => { const isMatch = Math.abs((m.amount ?? 0) - Number(verifyRow?.[verifyFields?.amount ?? ""] ?? 0)) < 0.01; return (
                    <label key={i} className={cn("flex cursor-pointer items-center justify-between border-b px-2.5 py-1.5 last:border-b-0", isMatch ? "bg-emerald-50 font-medium text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300" : "hover:bg-muted/50")}>
                      <span className="flex items-center gap-2"><Checkbox checked={verifyPicked.includes(i)} onCheckedChange={(c) => setVerifyPicked((p) => (c ? [...p, i] : p.filter((x) => x !== i)))} />{String(m.salesDate ?? "").slice(0, 10)} · {BANK_SOURCE_LABELS[m.sourceId ?? 0] ?? ""} · {m.storeCode}</span>
                      <span className="flex items-center gap-2">{isMatch && <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Same amount</span>}{formatValue(m.amount, "money")}</span>
                    </label>
                  ); }) : <p className="px-2.5 py-2 text-muted-foreground">No pending days</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Manual</span>
                  <Input type="date" value={manualLink.date} className="h-8 flex-1" onChange={(e) => setManualLink((m) => ({ ...m, date: e.target.value }))} />
                  <Input type="number" min={0} placeholder="Amount" value={manualLink.amount} className="h-8 flex-1" onChange={(e) => setManualLink((m) => ({ ...m, amount: e.target.value }))} />
                </div>
                <div className={cn("rounded-md border p-2", verifyBalanced ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300")}>
                  Picked {formatValue(verifyPickedTotal, "money")} · Bank {formatValue(verifyRow?.[verifyFields?.amount ?? ""], "money")} · Diff {formatValue(verifyDiff, "money")} {verifyBalanced ? "✔" : "· remarks required"}
                </div>
              </div>
            ) : verifyMatches.length ? (
              <div className="space-y-2 text-sm">
                <p className="text-muted-foreground">Sales Recon: {String(verifyMatches[0].salesDate ?? "").slice(0, 10)} · {BANK_SOURCE_LABELS[verifyMatches[0].sourceId ?? 0] ?? ""} · {verifyMatches[0].storeCode}</p>
                <p className="font-medium">Unverified bank deposits</p>
                <div className="max-h-72 overflow-auto rounded-md border">
                  {bankDeposits.length ? bankDeposits.map((d) => { const isMatch = Math.abs((d.credit ?? 0) - rawAmount) < 0.01; return (
                    <label key={d.id} className={cn("flex cursor-pointer items-center justify-between border-b px-2.5 py-1.5 last:border-b-0", isMatch ? "bg-emerald-50 font-medium text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300" : "hover:bg-muted/50")}>
                      <span className="flex items-center gap-2"><Checkbox checked={pickedBankIds.includes(d.id)} onCheckedChange={(c) => setPickedBankIds((p) => (c ? [...p, d.id] : p.filter((x) => x !== d.id)))} />{String(d.postedDate ?? "").slice(0, 10)} · {d.account}</span>
                      <span className="flex items-center gap-2">{isMatch && <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Same amount</span>}{formatValue(d.credit, "money")}</span>
                    </label>
                  ); }) : <p className="px-2.5 py-2 text-muted-foreground">No bank deposits found</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Manual amount</span>
                  <Input type="number" min={0} placeholder="Amount" value={manualLink.amount} className="h-8 flex-1" onChange={(e) => setManualLink((m) => ({ ...m, amount: e.target.value }))} />
                </div>
                <div className={cn("rounded-md border p-2", rawBalanced ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300")}>
                  Bank {formatValue(rawTotal, "money")} · {BANK_SOURCE_LABELS[verifyMatches[0].sourceId ?? 0] ?? "Report"} {formatValue(rawAmount, "money")} · Diff {formatValue(rawAmount - rawTotal, "money")} {rawBalanced ? "✔" : "· remarks required"}
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                ⚠ No match found. Only this row will be marked verified.
              </div>
            )}
            <Textarea value={verifyRemarks} onChange={(e) => setVerifyRemarks(e.target.value)} maxLength={500} rows={3} placeholder={canVerify && !verifyRemarks.trim() ? "Remarks (optional)" : "Remarks (required)"} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyRow(null)} disabled={verifySaving}>Cancel</Button>
            <Button onClick={() => verifyRow && void saveVerify(verifyRow, true)} disabled={verifySaving || verifyLoading || !canVerify}>
              {verifySaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Verify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteCount != null} onOpenChange={(open) => !open && setDeleteCount(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {config.title} data?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-bold text-foreground">{deleteCount} row(s)</span> {selectedKeys.length ? "" : " matching these filters"} will be permanently deleted. This cannot be undone.
              <span className="mt-2 block space-y-0.5">{deleteFilters.map(([label, value]) => <span key={label} className="block"><span className="font-medium text-foreground">{label}:</span> {value}</span>)}</span>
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
