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
import { MultiSelect } from "@/components/multi-select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ClipboardList, Download, FileSpreadsheet, Loader2, MoreHorizontal, Paperclip, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReconAttachmentList, ReconAttachmentsDialog, attachmentKeys } from "./components/ReconAttachmentsDialog";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { ReconAccess, ReconPage, useReconAccess } from "./useReconAccess";
import { useReconDateRange } from "./useReconDateRange";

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

const ENVELOPE_STATUSES = ["Verified", "Unverified"];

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
  const [marketFilter, setMarketFilter] = useState<string[]>([]);
  const { dateRange, setDateRange } = useReconDateRange();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReconManualEntry | null>(null);
  const [attachId, setAttachId] = useState<number | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deletingAll, setDeletingAll] = useState(false);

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
      setSelectedIds([]);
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

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((row) => String(row.market ?? "").trim().toUpperCase()).filter(Boolean))).sort(), [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => (marketFilter.length === 0 || marketFilter.includes(String(row.market ?? "").trim().toUpperCase())) && (!q || fields.some((f) => formatValue(row[f], FIELDS[f].kind).toLowerCase().includes(q))));
  }, [rows, search, marketFilter, fields]);

  const openAdd = () => {
    setEditingId(null);
    setPendingFiles([]);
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
        const added = await reconAdminService.addManualEntry(request);
        if (pendingFiles.length && added?.id) await reconAdminService.uploadManualEntryAttachments(added.id, pendingFiles).catch((error) => toast.error(error instanceof Error ? error.message : "Entry saved, but files failed to upload."));
        setPendingFiles([]);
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

  const deleteRows = selectedIds.length ? filteredRows.filter((r) => selectedIds.includes(r.id)) : filteredRows;
  const deleteFilters = selectedIds.length ? [["Selected", `${selectedIds.length} row(s) picked in the table`]] : [["Type", selectedType?.name ?? ""], ["Date", dateRange?.from ? `${formatApiDate(dateRange.from)} to ${formatApiDate(dateRange.to ?? dateRange.from)}` : ""], ["Market", marketFilter.join(", ")], ["Search", search.trim()]].filter(([, value]) => value);

  const handleDeleteAll = async () => {
    setDeletingAll(true);
    try {
      await reconAdminService.deleteManualEntries(deleteRows.map((r) => r.id));
      toast.success(`${deleteRows.length} entries deleted.`);
      setDeleteAllOpen(false);
      await loadEntries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete entries.");
    } finally {
      setDeletingAll(false);
    }
  };

  const handleExport = () => {
    if (!selectedType) return;
    const exportRows = filteredRows.map((row) => Object.fromEntries(fields.map((f) => [f, FIELDS[f].kind === "date" ? formatValue(row[f], "date") : row[f] ?? ""])));
    exportToExcel(exportRows, fields, Object.fromEntries(fields.map((f) => [f, labelOf(f)])), { sheetName: selectedType.name, fileName: `${selectedType.name} Entries` });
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

  const isEnvelope = selectedType?.name === "Envelope";
  const labelOf = (f: FieldKey) => (isEnvelope && f === "amount" ? "Recon Amount" : FIELDS[f].label);
  const setFormField = (f: FieldKey, value: string) => {
    if (!form) return;
    const next = { ...form, [f]: value };
    if (isEnvelope && f === "amount" && (!form.actualAmount || form.actualAmount === form.amount)) next.actualAmount = value;
    if (isEnvelope && (f === "amount" || f === "actualAmount") && next.amount !== "" && next.actualAmount !== "") next.status = Number(next.amount) === Number(next.actualAmount) ? "Verified" : "Unverified";
    setForm(next);
  };
  const attachEntry = rows.find((r) => r.id === attachId) ?? null;
  const editingEntry = rows.find((r) => r.id === editingId) ?? null;

  const saveActualAmount = async (r: ReconManualEntry, value: string) => {
    const actualAmount = value.trim() === "" ? null : Number(value);
    if (actualAmount === (r.actualAmount ?? null)) return;
    const status = actualAmount != null && Math.abs(actualAmount - Number(r.amount ?? 0)) < 0.005 ? "Verified" : "Unverified";
    const request = { ...Object.fromEntries(inputFields.map((f) => [f, f === "entryDate" ? String(r.entryDate ?? "").slice(0, 10) : r[f] ?? null])), entryType: Number(entryTypeId), actualAmount, status } as unknown as ReconManualEntryRequest;
    try {
      await reconAdminService.updateManualEntry(r.id, request);
      toast.success(`Actual amount saved · ${status}`);
      setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, actualAmount, status } : x)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save actual amount.");
    }
  };

  const columns: Column<ReconManualEntry>[] = [
    ...(access.removeAll ? [{ key: "select", header: "", className: "w-8", accessor: (r: ReconManualEntry) => <Checkbox checked={selectedIds.includes(r.id)} onCheckedChange={(c) => setSelectedIds((p) => (c ? [...p, r.id] : p.filter((x) => x !== r.id)))} /> }] : []),
    ...fields.map((f) => ({
      key: f,
      header: labelOf(f),
      className: FIELDS[f].kind === "money" ? "whitespace-nowrap text-right tabular-nums" : "whitespace-nowrap",
      accessor: (r: ReconManualEntry) => isEnvelope && f === "actualAmount" && access.edit ? (
        <Input key={`${r.id}-${r.actualAmount}`} type="number" step="0.01" defaultValue={r.actualAmount ?? ""} className="ml-auto h-8 w-28 text-right tabular-nums" onBlur={(e) => void saveActualAmount(r, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      ) : formatValue(r[f], FIELDS[f].kind) || "—",
      sum: FIELDS[f].kind === "money" || FIELDS[f].kind === "number" ? (total: number) => formatValue(total, FIELDS[f].kind) : undefined,
    })),
    ...(isEnvelope ? [{
      key: "attachments",
      header: "Attachments",
      className: "whitespace-nowrap text-center",
      accessor: (r: ReconManualEntry) => {
        const count = attachmentKeys(r).length;
        return (
          <Button variant="ghost" size="sm" className={cn("h-8 gap-1", count ? "text-primary" : "text-muted-foreground")} onClick={() => setAttachId(r.id)}>
            <Paperclip className="h-4 w-4" /> {count || (access.edit ? "Add" : "—")}
          </Button>
        );
      },
    }] : []),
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={!selectedType}>
                {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-1.5 h-4 w-4" />} Excel
                <MoreHorizontal className="ml-1.5 h-4 w-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={handleDownloadTemplate}>
                <Download className="mr-2 h-4 w-4" /> Download Template
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExport} disabled={filteredRows.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Export Excel
              </DropdownMenuItem>
              {access.upload && <DropdownMenuItem onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                <Upload className="mr-2 h-4 w-4" /> Upload Excel
              </DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          {selectedIds.length > 0 && <Button variant="outline" size="sm" onClick={() => setSelectedIds([])}><X className="mr-1.5 h-4 w-4" /> Clear ({selectedIds.length})</Button>}
          {access.removeAll && <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setDeleteAllOpen(true); }} disabled={deleteRows.length === 0}>
            <Trash2 className="mr-1.5 h-4 w-4" /> {selectedIds.length ? `Delete selected (${deleteRows.length})` : `Delete All (${deleteRows.length})`}
          </Button>}
          {access.add && <Button size="sm" onClick={openAdd} disabled={!selectedType}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Entry
          </Button>}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} />
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={entryTypeId} onValueChange={(value) => { setEntryTypeId(value); setSearch(""); setMarketFilter([]); }}>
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
        <ReconDateRangePicker value={dateRange} onChange={setDateRange} className="w-auto border-input bg-background text-foreground hover:bg-accent" />
        <MultiSelect options={marketOptions.map((market) => ({ value: market, label: market }))} value={marketFilter} onChange={setMarketFilter} placeholder="All markets" className="w-56" />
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
            onRowClick={access.removeAll ? (row) => setSelectedIds((p) => (p.includes(row.id) ? p.filter((x) => x !== row.id) : [...p, row.id])) : undefined}
            rowClassName={(row) => (selectedIds.includes(row.id) ? "bg-primary/10 hover:bg-primary/15" : undefined)}
            columns={columns}
            hideSearch
            stickyHeader
            pageSize={15}
            rowKey={(row) => String(row.id)}
            emptyMessage="No entries found."
          />
        )}
      </Card>

      <ReconAttachmentsDialog title={attachEntry ? `${attachEntry.storeCode} · ${String(attachEntry.entryDate ?? "").slice(0, 10)}` : null} entries={attachEntry ? [attachEntry] : []} canEdit={access.edit} onChanged={loadEntries} onClose={() => setAttachId(null)} />

      <Dialog open={form != null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId == null ? "Add" : "Edit"} {selectedType?.name}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {inputFields.map((f) => (
                <div key={f} className="space-y-1.5">
                  <Label>{labelOf(f)}{(f === "entryDate" || f === "storeCode") && " *"}</Label>
                  {isEnvelope && f === "status" ? (
                    <Select value={form.status || undefined} onValueChange={(value) => setFormField("status", value)}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Select status" /></SelectTrigger>
                      <SelectContent>
                        {ENVELOPE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                  <Input
                    type={FIELDS[f].kind === "date" ? "date" : FIELDS[f].kind === "number" || FIELDS[f].kind === "money" ? "number" : "text"}
                    step={FIELDS[f].kind === "money" ? "0.01" : undefined}
                    value={form[f] ?? ""}
                    onChange={(e) => setFormField(f, e.target.value)}
                    className="h-9"
                  />
                  )}
                </div>
              ))}
            </div>
          )}
          {form && isEnvelope && (
            <div className="space-y-1.5 border-t pt-3">
              <Label>Attachments</Label>
              {editingEntry ? <ReconAttachmentList entry={editingEntry} canEdit={access.edit} onChanged={loadEntries} /> : (
                <div className="space-y-1.5">
                  <Input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setPendingFiles(Array.from(e.target.files ?? []))} className="h-9" />
                  {pendingFiles.length > 0 && <p className="text-xs text-muted-foreground">{pendingFiles.length} file(s) will be attached after save.</p>}
                </div>
              )}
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

      <AlertDialog open={deleteAllOpen} onOpenChange={(open) => !open && !deletingAll && setDeleteAllOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" /> Delete {deleteRows.length} {selectedType?.name} entries?
            </AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-bold text-foreground">{deleteRows.length} row(s)</span>{selectedIds.length ? "" : " matching these filters"} will be permanently deleted. This cannot be undone.
              <span className="mt-2 block space-y-0.5">{deleteFilters.map(([label, value]) => <span key={label} className="block"><span className="font-medium text-foreground">{label}:</span> {value}</span>)}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingAll}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void handleDeleteAll()} disabled={deletingAll}>
              {deletingAll && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Delete {deleteRows.length}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
