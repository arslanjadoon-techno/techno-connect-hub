import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportToExcel } from "@/lib/excel-export";
import {
  dailyCommissionFilterService,
  type AffirmTransaction,
} from "@/services/portals/commission/daily-commission-filter.service";

const STATUSES = ["ELIGIBLE", "CANCELLED", "NEGATIVE", "ZERO", "UNMATCHED"] as const;

const STATUS_TEXT: Record<AffirmTransaction["status"], string> = {
  ELIGIBLE: "Counted, $3",
  CANCELLED: "Cancelled by a matching negative",
  NEGATIVE: "Negative, never counted",
  ZERO: "Zero, never counted",
  UNMATCHED: "No sales points row to add it to",
};

const money = (v: number | null | undefined) =>
  v === null || v === undefined ? "" : `$${v.toFixed(2)}`;

/* Every Affirm transaction of the current upload with its status; "Unmatched" lists the ones that get no commission */
export default function AffirmTransactionsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [rows, setRows] = useState<AffirmTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    dailyCommissionFilterService
      .getDailyCommissionAffirmTransactions()
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((e) => toast.error((e as Error).message || "Could not load Affirm transactions"))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);
  const commission = useMemo(() => rows.reduce((a, r) => a + (r.affirmCommission ?? 0), 0), [rows]);

  const shown = useMemo(() => {
    const term = search.trim().toUpperCase();
    return rows.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (!term ||
          r.ntid.toUpperCase().includes(term) ||
          (r.market ?? "").toUpperCase().includes(term) ||
          (r.applicationNo ?? "").toUpperCase().includes(term)),
    );
  }, [rows, status, search]);

  const onExport = () => {
    const columns: [keyof AffirmTransaction, string][] = [
      ["rowNum", "Excel Row"],
      ["market", "Market"],
      ["normalizedMarket", "Normalized Market"],
      ["storeId", "StoreID"],
      ["storeName", "Store Name"],
      ["ntid", "Emp ID"],
      ["invoiceNo", "Invoice #"],
      ["invoiceDate", "Invoice Date"],
      ["applicationNo", "Application No"],
      ["financeCompany", "Finance Company"],
      ["invoiceAmount", "Invoice Amount"],
      ["approvedAmount", "Approved Amount"],
      ["financedAmount", "Financed Amount"],
      ["nonFinancedAmount", "Non-Financed Amount"],
      ["status", "Status"],
      ["unmatchedReason", "Unmatched Reason"],
      ["pairRowNum", "Pair Row"],
      ["affirmCommission", "Affirm Sales Points"],
    ];
    exportToExcel(
      shown.map((r) => Object.fromEntries(columns.map(([k]) => [k, r[k] ?? ""]))),
      columns.map(([k]) => k),
      Object.fromEntries(columns),
      {
        sheetName: "Affirm",
        fileName: status === "UNMATCHED" ? "Affirm_Unmatched" : "Affirm_Transactions",
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl">
        <DialogHeader>
          <DialogTitle>Affirm transactions</DialogTitle>
          <DialogDescription>
            Current Affirm upload. A negative cancels the earliest positive of the same NTID and
            Financed Amount; each remaining positive pays $3 to the NTID + Market row. Unmatched
            transactions (blank Market, or no sales points row for that NTID + Market) get nothing.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded bg-muted px-2 py-1">{rows.length} transactions</span>
          {STATUSES.map((s) => (
            <span key={s} className="rounded bg-muted px-2 py-1">
              {s.charAt(0) + s.slice(1).toLowerCase()}: {counts[s] ?? 0}
            </span>
          ))}
          <span className="rounded bg-primary/10 px-2 py-1 font-medium text-primary">
            Affirm sales points {money(commission)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "UNMATCHED" ? "Unmatched report" : s.charAt(0) + s.slice(1).toLowerCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="w-60"
            placeholder="Search NTID, Market, Application No"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={onExport}
            disabled={!shown.length}
          >
            <Download className="mr-1 h-4 w-4" />
            Export
          </Button>
        </div>

        <div className="max-h-[55vh] overflow-auto rounded border">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              {/* Matching uses the live commission summary, which takes as long as Recalculate */}
              Checking every transaction against the sales points summary, this takes about a
              minute...
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted">
                <tr className="text-left">
                  {[
                    "Row",
                    "Market",
                    "NTID",
                    "Invoice #",
                    "Invoice Date",
                    "Application No",
                    "Financed",
                    "Status",
                    "Pair Row",
                    "Affirm",
                  ].map((h) => (
                    <th key={h} className="whitespace-nowrap px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.rowNum} className="border-t">
                    <td className="px-2 py-1">{r.rowNum}</td>
                    <td className="px-2 py-1">{r.market ?? ""}</td>
                    <td className="px-2 py-1 font-mono">{r.ntid}</td>
                    <td className="px-2 py-1">{r.invoiceNo ?? ""}</td>
                    <td className="whitespace-nowrap px-2 py-1">{r.invoiceDate ?? ""}</td>
                    <td className="px-2 py-1">{r.applicationNo ?? ""}</td>
                    <td className="px-2 py-1 text-right">{money(r.financedAmount)}</td>
                    <td className="px-2 py-1" title={r.unmatchedReason ?? STATUS_TEXT[r.status]}>
                      {r.status}
                      {r.unmatchedReason ? ` (${r.unmatchedReason.toLowerCase()})` : ""}
                    </td>
                    <td className="px-2 py-1">{r.pairRowNum ?? ""}</td>
                    <td className="px-2 py-1 text-right">{money(r.affirmCommission)}</td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={10} className="p-4 text-center text-muted-foreground">
                      {status === "UNMATCHED"
                        ? "No unmatched Affirm transactions."
                        : "No Affirm transactions."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
