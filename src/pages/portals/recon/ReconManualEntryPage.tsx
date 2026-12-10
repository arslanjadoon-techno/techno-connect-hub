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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DataTable, type Column } from "@/components/data-table";
import { exportToExcel } from "@/lib/excel-export";
import {
  reconAdminService,
  type ReconMappingType,
  type ReconManualEntry,
  type ReconManualEntryRequest,
} from "@/services/portals/recon";
import { ReconDateRangePicker } from "./components/ReconDateRangePicker";
import { ClipboardList, Download, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { ReconAccess, ReconPage, useReconAccess } from "./useReconAccess";

type FieldKey = Exclude<keyof ReconManualEntryRequest, "entryType">;
type FieldKind = "text" | "date" | "number" | "money";

const FIELDS: Record<FieldKey, { label: string; kind?: FieldKind; sample: string | number }> = {
  entryDate: { label: "Date", kind: "date", sample: "11/01/2026" },
  market: { label: "Market", sample: "ARIZONA" },
  storeCode: { label: "Store Code", sample: "TECH1255" },
  storeName: { label: "Store Name", sample: "1255 W MAIN STREET" },
  company: { label: "Company", sample: "Techno Communications" },
  category: { label: "Category", sample: "Supplies" },
  description: { label: "Description", sample: "Item description" },
  quantity: { label: "Qty", kind: "number", sample: 1 },
  amount: { label: "Amount", kind: "money", sample: 100 },
  actualAmount: { label: "Actual Amount", kind: "money", sample: 100 },
  status: { label: "Status", sample: "Verified" },
  empCode: { label: "Emp Code", sample: "MWX84797" },
  empName: { label: "Emp Name", sample: "John Doe" },
  receipt: { label: "Receipt", sample: "" },
  emailLink: { label: "Email Link", sample: "" },
  dmMm: { label: "DM/MM", sample: "" },
  approval: { label: "Approval", sample: "" },
  managementApproval: { label: "Management Approval", sample: "" },
  remarks: { label: "Remarks", sample: "" },
};

const EXPENSE_FIELDS: FieldKey[] = ["entryDate", "market", "storeCode", "company", "category", "description", "amount", "remarks", "receipt", "emailLink", "dmMm", "approval", "managementApproval"];

const TYPE_FIELDS: Record<string, FieldKey[]> = {
  "DSI Sales": ["entryDate", "market", "storeCode", "storeName", "description", "quantity", "amount", "remarks"],
  Envelope: ["entryDate", "market", "storeCode", "storeName", "amount", "actualAmount", "status", "remarks"],
  Expenses: EXPENSE_FIELDS,
  Others: EXPENSE_FIELDS,
  "Emp Deductions": ["entryDate", "market", "storeCode", "storeName", "category", "amount", "empCode", "empName", "remarks"],
};

function formatApiDate(date: Date): string {
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}

function getDefaultDateRange(): DateRange {
  const now = new Date();
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
}

function formatValue(value: unknown, kind: FieldKind = "text"): string {
  if (value === null || value === undefined || value === "") return "";
  if (kind === "money" && typeof value === "number") return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (kind === "date") return String(value).slice(0, 10);
  return String(value);
}

export default function ReconManualEntryPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [entryTypes, setEntryTypes] = useState<ReconMappingType[]>([]);
  const [entryTypeId, setEntryTypeId] = useState("");
  const access = useReconAccess(ReconPage.ManualEntries, entryTypeId);
  const allowedTypes = entryTypes.filter((type) => access.canItem(ReconPage.ManualEntries, ReconAccess.View, String(type.id)));
  const [rows, setRows] = useState<ReconManualEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => getDefaultDateRange());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReconManualEntry | null>(null);

  useEffect(() => {
    reconAdminService
      .getManualEntryTypes()
      .then((types) => {
        setEntryTypes(types);
        if (types[0]) setEntryTypeId(String(types[0].id));
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Failed to load entry types."));
  }, []);

  useEffect(() => {
    if (access.loaded && allowedTypes.length && !allowedTypes.some((type) => String(type.id) === entryTypeId)) setEntryTypeId(String(allowedTypes[0].id));
  }, [access.loaded, allowedTypes.map((type) => type.id).join(), entryTypeId]);

  const selectedType = entryTypes.find((x) => String(x.id) === entryTypeId);
  const fields = (selectedType && TYPE_FIELDS[selectedType.name]) || [];
  const inputFields = fields;

  const loadEntries = useCallback(async () => {
    if (!entryTypeId || !dateRange?.from) return;
    try {
      setLoading(true);
      setRows(await reconAdminService.getManualEntries(Number(entryTypeId), formatApiDate(dateRange.from), formatApiDate(dateRange.to ?? dateRange.from)));
    } catch (error) {
      setRows([]);
      toast.error(error instanceof Error ? error.message : "Failed to load entries.");
    } finally {
      setLoading(false);
    }
  }, [entryTypeId, dateRange]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => fields.some((f) => formatValue(row[f], FIELDS[f].kind).toLowerCase().includes(q)));
  }, [rows, search, fields]);

  const openAdd = () => {
    setEditingId(null);
    setForm(Object.fromEntries(inputFields.map((f) => [f, ""])));
  };

  const openEdit = (entry: ReconManualEntry) => {
    setEditingId(entry.id);
    setForm(Object.fromEntries(inputFields.map((f) => [f, f === "entryDate" ? String(entry.entryDate ?? "").slice(0, 10) : String(entry[f] ?? "")])));
  };

  const handleSave = async () => {
    if (!form || !form.entryDate || !form.storeCode?.trim()) {
      toast.error("Date and Store Code are required.");
      return;
    }
    const request = Object.fromEntries(
      inputFields.map((f) => {
        const kind = FIELDS[f].kind;
        const value = form[f]?.trim() ?? "";
        return [f, value === "" ? null : kind === "number" || kind === "money" ? Number(value) : value];
      }),
    ) as unknown as ReconManualEntryRequest;
    request.entryType = Number(entryTypeId);

    try {
      setSaving(true);
      if (editingId == null) {
        await reconAdminService.addManualEntry(request);
        toast.success("Entry added successfully.");
      } else {
        await reconAdminService.updateManualEntry(editingId, request);
        toast.success("Entry updated successfully.");
      }
      setForm(null);
      await loadEntries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await reconAdminService.deleteManualEntry(deleteTarget.id);
      toast.success("Entry deleted successfully.");
      setDeleteTarget(null);
      await loadEntries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete entry.");
    }
  };

  const handleDownloadTemplate = () => {
    if (!selectedType) return;
    const headers = inputFields.map((f) => FIELDS[f].label);
    const sampleRow = Object.fromEntries(inputFields.map((f) => [FIELDS[f].label, FIELDS[f].sample]));
    exportToExcel([sampleRow], headers, Object.fromEntries(headers.map((h) => [h, h])), { sheetName: selectedType.name, fileName: `${selectedType.name} Template` });
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !selectedType) return;
    try {
      setUploading(true);
      const response = await reconAdminService.uploadManualEntries(file, selectedType.id);
      toast.success(response.message);
      await loadEntries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const columns: Column<ReconManualEntry>[] = [
    ...fields.map((f) => ({
      key: f,
      header: FIELDS[f].label,
      className: FIELDS[f].kind === "money" ? "whitespace-nowrap text-right tabular-nums" : "whitespace-nowrap",
      accessor: (r: ReconManualEntry) => formatValue(r[f], FIELDS[f].kind) || "—",
      sum: FIELDS[f].kind === "money" || FIELDS[f].kind === "number" ? (total: number) => formatValue(total, FIELDS[f].kind) : undefined,
    })),
    ...(access.edit || access.remove ? [{
      key: "actions",
      header: "",
      className: "whitespace-nowrap text-right",
      accessor: (r: ReconManualEntry) => (
        <div className="flex justify-end gap-1">
          {access.edit && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
            <Pencil className="h-4 w-4" />
          </Button>}
          {access.remove && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteTarget(r)}>
            <Trash2 className="h-4 w-4" />
          </Button>}
        </div>
      ),
    }] : []),
  ];

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Manual Entries</h1>
            <p className="text-sm text-muted-foreground">DSI, envelopes, expenses, others and employee deductions</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleDownloadTemplate} disabled={!selectedType}>
            <Download className="mr-1.5 h-4 w-4" /> Download Template
          </Button>
          {access.upload && <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={!selectedType || uploading}>
            {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />} Upload Excel
          </Button>}
          {access.add && <Button size="sm" onClick={openAdd} disabled={!selectedType}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Entry
          </Button>}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} />
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={entryTypeId} onValueChange={(value) => { setEntryTypeId(value); setSearch(""); }}>
          <SelectTrigger className="h-9 w-48">
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
          <SelectContent>
            {allowedTypes.map((type) => (
              <SelectItem key={type.id} value={String(type.id)}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ReconDateRangePicker value={dateRange} onChange={setDateRange} />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-9 min-w-[220px] flex-1" />
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Loading entries...</p>
          </div>
        ) : (
          <DataTable<ReconManualEntry>
            rows={filteredRows}
            columns={columns}
            hideSearch
            stickyHeader
            pageSize={15}
            rowKey={(row) => String(row.id)}
            emptyMessage="No entries found."
          />
        )}
      </Card>

      <Dialog open={form != null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId == null ? "Add" : "Edit"} {selectedType?.name}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {inputFields.map((f) => (
                <div key={f} className="space-y-1.5">
                  <Label>{FIELDS[f].label}{(f === "entryDate" || f === "storeCode") && " *"}</Label>
                  <Input
                    type={FIELDS[f].kind === "date" ? "date" : FIELDS[f].kind === "number" || FIELDS[f].kind === "money" ? "number" : "text"}
                    step={FIELDS[f].kind === "money" ? "0.01" : undefined}
                    value={form[f] ?? ""}
                    onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                    className="h-9"
                  />
                </div>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget != null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.storeCode} on {String(deleteTarget?.entryDate ?? "").slice(0, 10)} will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDelete()}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
