import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { exportToExcel } from "@/lib/excel-export";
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
import {
  reconAdminService,
  type ReconMapping,
  type ReconMappingRequest,
  type ReconMappingType,
} from "@/services/portals/recon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Copy, Download, FileSpreadsheet, Link2, Loader2, MoreHorizontal, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { ReconAccess, ReconPage, useReconAccess } from "./useReconAccess";

const MAPPING_KEY_LABELS: Record<string, string> = {
  Loomis: "Serial",
  "Card Point": "MID",
  Superior: "Device",
  TWG: "Safe",
  Brinks: "Safe ID",
  Responsible: "Market",
  Bank: "Account (last 4)",
};

const HIDDEN_FIELDS: Record<string, string[]> = {
  Superior: ["account"],
  Brinks: ["account"],
  "Card Point": ["account"],
  Responsible: ["effectiveFrom", "effectiveTo"],
};

const EMPTY_FORM: ReconMappingRequest = {
  mappingTypeId: 0,
  mappingKey: "",
  market: "",
  storeCode: "",
  storeName: "",
  account: "",
  effectiveFrom: "",
  effectiveTo: "",
};

export default function ReconMappingPage() {
  const [mappingTypes, setMappingTypes] = useState<ReconMappingType[]>([]);
  const [mappingTypeId, setMappingTypeId] = useState<string>("");
  const access = useReconAccess(ReconPage.Mapping, mappingTypeId);
  const allowedTypes = mappingTypes.filter((type) => access.canItem(ReconPage.Mapping, ReconAccess.View, String(type.id)));
  const [mappings, setMappings] = useState<ReconMapping[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState("all");
  const [dupColumn, setDupColumn] = useState("none");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ReconMappingRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReconMapping | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [deleteAllText, setDeleteAllText] = useState("");
  const [deletingAll, setDeletingAll] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    reconAdminService
      .getMappingTypes()
      .then((types) => {
        setMappingTypes(types);
        if (types[0]) setMappingTypeId(String(types[0].id));
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Failed to load mapping types."));
  }, []);

  useEffect(() => {
    if (access.loaded && allowedTypes.length && !allowedTypes.some((type) => String(type.id) === mappingTypeId)) setMappingTypeId(String(allowedTypes[0].id));
  }, [access.loaded, allowedTypes.map((type) => type.id).join(), mappingTypeId]);

  const loadMappings = useCallback(async () => {
    if (!mappingTypeId) return;
    try {
      setLoading(true);
      setMappings(await reconAdminService.getMappings(Number(mappingTypeId)));
    } catch (error) {
      setMappings([]);
      toast.error(error instanceof Error ? error.message : "Failed to load mappings.");
    } finally {
      setLoading(false);
    }
  }, [mappingTypeId]);

  useEffect(() => {
    void loadMappings();
  }, [loadMappings]);

  const selectedType = mappingTypes.find((x) => String(x.id) === mappingTypeId);
  const keyLabel = (selectedType && MAPPING_KEY_LABELS[selectedType.name]) || "Mapping Key";
  const storeNameLabel = selectedType?.name === "Responsible" ? "Responsible" : "Address";
  const hiddenFields = (selectedType && HIDDEN_FIELDS[selectedType.name]) || [];

  const marketOptions = useMemo(() => Array.from(new Set(mappings.map((m) => (m.market ?? "").trim().toUpperCase()).filter(Boolean))).sort(), [mappings]);

  const filteredMappings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = mappings.filter((m) =>
      (marketFilter === "all" || (m.market ?? "").trim().toUpperCase() === marketFilter) &&
      (!q || [m.mappingKey, m.market, m.storeCode, m.storeName, m.account].some((v) => (v ?? "").toLowerCase().includes(q))),
    );
    if (dupColumn === "none") return rows;
    const value = (m: ReconMapping) => String(m[dupColumn as keyof ReconMapping] ?? "").trim().toUpperCase();
    const counts = rows.reduce((map, m) => map.set(value(m), (map.get(value(m)) ?? 0) + 1), new Map<string, number>());
    return rows.filter((m) => value(m) && (counts.get(value(m)) ?? 0) > 1).sort((a, b) => value(a).localeCompare(value(b), undefined, { numeric: true }) || (a.effectiveFrom ?? "").localeCompare(b.effectiveFrom ?? ""));
  }, [mappings, search, marketFilter, dupColumn]);

  const dupValues = dupColumn === "none" ? 0 : new Set(filteredMappings.map((m) => String(m[dupColumn as keyof ReconMapping] ?? "").trim().toUpperCase())).size;

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, mappingTypeId: Number(mappingTypeId) });
  };

  const openEdit = (mapping: ReconMapping) => {
    setEditingId(mapping.id);
    setForm({
      mappingTypeId: mapping.mappingTypeId,
      mappingKey: mapping.mappingKey,
      market: mapping.market ?? "",
      storeCode: mapping.storeCode ?? "",
      storeName: mapping.storeName ?? "",
      account: mapping.account ?? "",      effectiveFrom: mapping.effectiveFrom?.slice(0, 10) ?? "",
      effectiveTo: mapping.effectiveTo?.slice(0, 10) ?? "",
    });
  };

  const handleSave = async () => {
    if (!form || !form.mappingKey.trim()) {
      toast.error(`${keyLabel} is required.`);
      return;
    }
    try {
      setSaving(true);
      const request = { ...form, effectiveFrom: form.effectiveFrom || null, effectiveTo: form.effectiveTo || null };
      if (editingId == null) {
        await reconAdminService.addMapping(request);
        toast.success("Mapping added successfully.");
      } else {
        await reconAdminService.updateMapping(editingId, request);
        toast.success("Mapping updated successfully.");
      }
      setForm(null);
      await loadMappings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save mapping.");
    } finally {
      setSaving(false);
    }
  };

  const templateFields = ([
    ["mappingKey", "Mapping Key", "ABC123"],
    ["storeCode", "Store Code", "TECH123"],
    ["market", "Market", "MARKET"],
    ["storeName", "Store Name", "Name"],
    ["account", "Account", "1234"],
  ] as [string, string, string][]).filter(([field]) => !hiddenFields.includes(field));

  const handleDownloadTemplate = () => {
    if (!selectedType) return;
    const headers = templateFields.map(([, header]) => header);
    exportToExcel([Object.fromEntries(templateFields.map(([, header, sample]) => [header, sample]))], headers, Object.fromEntries(headers.map((h) => [h, h])), { sheetName: selectedType.name, fileName: `${selectedType.name} Mapping Template` });
  };

  const exportFields = ([
    ["mappingKey", keyLabel],
    ["market", "Market"],
    ["storeCode", "Store Code"],
    ["storeName", storeNameLabel],
    ["account", "Account"],
    ["effectiveFrom", "Effective From"],
    ["effectiveTo", "Effective To"],
  ] as [keyof ReconMapping, string][]).filter(([field]) => !hiddenFields.includes(field));

  const handleExport = () => {
    if (!selectedType) return;
    const rows = filteredMappings.map((m) => Object.fromEntries(exportFields.map(([field]) => [field, field === "effectiveFrom" || field === "effectiveTo" ? (m[field] as string | null)?.slice(0, 10) ?? "" : m[field] ?? ""])));
    exportToExcel(rows, exportFields.map(([field]) => field), Object.fromEntries(exportFields), { sheetName: selectedType.name, fileName: `${selectedType.name} Mapping` });
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !selectedType) return;
    try {
      setUploading(true);
      const response = await reconAdminService.uploadMappings(file, selectedType.id);
      toast.success(response.message);
      await loadMappings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload mappings.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await reconAdminService.deleteMapping(deleteTarget.id);
      toast.success("Mapping deleted successfully.");
      setDeleteTarget(null);
      await loadMappings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete mapping.");
    }
  };

  const handleDeleteAll = async () => {
    setDeletingAll(true);
    try {
      await reconAdminService.deleteMappings(filteredMappings.map((r) => r.id));
      toast.success(`${filteredMappings.length} mappings deleted.`);
      setDeleteAllOpen(false);
      setDupColumn("none");
      await loadMappings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete mappings.");
    } finally {
      setDeletingAll(false);
    }
  };

  const columns = useMemo(() => ([
    { key: "mappingKey", header: keyLabel, className: "whitespace-nowrap", accessor: (r) => <span className="font-mono text-xs">{r.mappingKey}</span> },
    { key: "market", header: "Market", className: "whitespace-nowrap", accessor: (r) => r.market || "—" },
    { key: "storeCode", header: "Store Code", className: "whitespace-nowrap", accessor: (r) => r.storeCode || "—" },
    { key: "storeName", header: storeNameLabel, className: "whitespace-nowrap", accessor: (r) => r.storeName || "—" },
    { key: "account", header: "Account", className: "whitespace-nowrap", accessor: (r) => r.account || "—" },    { key: "effectiveFrom", header: "Effective From", className: "whitespace-nowrap", accessor: (r) => r.effectiveFrom?.slice(0, 10) || "—" },
    { key: "effectiveTo", header: "Effective To", className: "whitespace-nowrap", accessor: (r) => r.effectiveTo?.slice(0, 10) || "—" },
    {
      key: "actions",
      header: "",
      className: "whitespace-nowrap text-right",
      accessor: (r) => (
        <div className="flex justify-end gap-1">
          {access.edit && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
            <Pencil className="h-4 w-4" />
          </Button>}
          {access.remove && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteTarget(r)}>
            <Trash2 className="h-4 w-4" />
          </Button>}
        </div>
      ),
    },
  ] as Column<ReconMapping>[]).filter((column) => !hiddenFields.includes(column.key) && (column.key !== "actions" || access.edit || access.remove)), [keyLabel, storeNameLabel, selectedType?.name, access.edit, access.remove]);

  const mappingTable = useMemo(() => (
    <DataTable<ReconMapping>
      rows={filteredMappings}
      columns={columns}
      hideSearch
      stickyHeader
      pageSize={15}
      rowKey={(row) => String(row.id)}
      emptyMessage="No mappings found."
    />
  ), [filteredMappings, columns]);

  const formFields = ([
    ["mappingKey", keyLabel],
    ["market", "Market"],
    ["storeCode", "Store Code"],
    ["storeName", storeNameLabel],
    ["account", "Account"],    ["effectiveFrom", "Effective From"],
    ["effectiveTo", "Effective To"],
  ] as [keyof ReconMappingRequest, string][]).filter(([field]) => !hiddenFields.includes(field));

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Recon Mapping</h1>
            <p className="text-sm text-muted-foreground">Vendor key to market and store mapping</p>
          </div>
        </div>
        <div className="flex gap-2">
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
              <DropdownMenuItem onClick={handleExport} disabled={filteredMappings.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Export Excel
              </DropdownMenuItem>
              {access.upload && <DropdownMenuItem onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                <Upload className="mr-2 h-4 w-4" /> Upload Excel
              </DropdownMenuItem>}
              {access.remove && <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => { setDeleteAllText(""); setDeleteAllOpen(true); }} disabled={filteredMappings.length === 0}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete all ({filteredMappings.length})
                </DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
          {access.add && <Button size="sm" onClick={openAdd} disabled={!mappingTypeId}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Mapping
          </Button>}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} />
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={mappingTypeId} onValueChange={(value) => { setMappingTypeId(value); setSearch(""); setMarketFilter("all"); setDupColumn("none"); }}>
          <SelectTrigger className="h-9 w-48">
            <SelectValue placeholder="Select vendor" />
          </SelectTrigger>
          <SelectContent>
            {allowedTypes.map((type) => (
              <SelectItem key={type.id} value={String(type.id)}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={marketFilter} onValueChange={setMarketFilter}>
          <SelectTrigger className="h-9 w-48">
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
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${keyLabel.toLowerCase()}, market, store...`}
          className="h-9 min-w-[220px] flex-1"
        />
        <div className={`flex h-9 items-center rounded-md border pl-2.5 ${dupColumn !== "none" ? "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/10" : "bg-background"}`}>
          <Copy className={`h-4 w-4 shrink-0 ${dupColumn !== "none" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`} />
          <Select value={dupColumn} onValueChange={setDupColumn}>
            <SelectTrigger className="h-8 w-44 border-0 bg-transparent shadow-none focus:ring-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Find duplicates</SelectItem>
              {exportFields.filter(([field]) => field !== "market" && field !== "effectiveFrom" && field !== "effectiveTo").map(([field, label]) => (
                <SelectItem key={field} value={field}>
                  Duplicate {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {dupColumn !== "none" && (
            <>
              <span className={`mr-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${dupValues ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}`}>{dupValues ? `${dupValues} values · ${filteredMappings.length} rows` : "No duplicates"}</span>
              <Button variant="ghost" size="icon" className="mr-0.5 h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => setDupColumn("none")}>
                <X className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Loading mappings...</p>
          </div>
        ) : (
          mappingTable
        )}
      </Card>

      <Dialog open={form != null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId == null ? "Add Mapping" : "Edit Mapping"} - {selectedType?.name}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              {formFields.map(([field, label]) => (
                <div key={field} className="space-y-1.5">
                  <Label>{label}{field === "mappingKey" && " *"}</Label>
                  <Input
                    type={field === "effectiveFrom" || field === "effectiveTo" ? "date" : "text"}
                    value={String(form[field] ?? "")}
                    onChange={(e) => setForm({ ...form, [field]: field === "storeCode" ? e.target.value.toUpperCase() : e.target.value })}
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
            <AlertDialogTitle>Delete mapping?</AlertDialogTitle>
            <AlertDialogDescription>
              {keyLabel} "{deleteTarget?.mappingKey}" will be removed.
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
              <Trash2 className="h-5 w-5" /> Delete {filteredMappings.length} {selectedType?.name} mappings?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {filteredMappings.length === mappings.length ? `All ${selectedType?.name} mappings will be removed.` : `Only the ${filteredMappings.length} rows shown by the current filter will be removed.`} This cannot be undone. Export Excel first if you need a backup.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <p className="text-sm">Type <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-semibold">DELETE</span> to confirm</p>
            <Input value={deleteAllText} onChange={(e) => setDeleteAllText(e.target.value)} placeholder="DELETE" className="h-9" autoFocus />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingAll}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void handleDeleteAll()} disabled={deleteAllText !== "DELETE" || deletingAll}>
              {deletingAll && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Delete {filteredMappings.length}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
