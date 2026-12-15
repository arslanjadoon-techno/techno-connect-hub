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
import { MultiSelect } from "@/components/multi-select";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, Copy, Download, FileSpreadsheet, Link2, Loader2, MoreHorizontal, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { storesService } from "@/services/user-manager/stores.service";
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

const BANK_MAPPING_TYPE = "7";
const BANK_VIEWS = [["2", "Card"], ["1", "Cash"]] as const;

export default function ReconMappingPage() {
  const [mappingTypes, setMappingTypes] = useState<ReconMappingType[]>([]);
  const [mappingTypeId, setMappingTypeId] = useState<string>("");
  const [bankView, setBankView] = useState("all");
  const [bankTypes, setBankTypes] = useState<Map<string, number> | null>(null);
  const access = useReconAccess(ReconPage.Mapping, mappingTypeId);
  const allowedTypes = mappingTypes.filter((type) => access.canItem(ReconPage.Mapping, ReconAccess.View, String(type.id)));
  const [mappings, setMappings] = useState<ReconMapping[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState<string[]>([]);
  const [dupColumns, setDupColumns] = useState<string[]>([]);
  const [umStores, setUmStores] = useState<{ techId?: string; marketName?: string; address?: string; name: string }[]>([]);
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
    storesService.getStoreDropdownList().then((res) => setUmStores(res.success && Array.isArray(res.data) ? res.data : [])).catch(() => setUmStores([]));
  }, []);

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
  const isBank = mappingTypeId === BANK_MAPPING_TYPE;

  useEffect(() => {
    if (!isBank || bankTypes) return;
    reconAdminService.getBankAccountTypes().then((list) => setBankTypes(new Map(list.map((x) => [x.account.trim(), x.reconTypeId])))).catch(() => { setBankTypes(new Map()); toast.error("Failed to load bank account types."); });
  }, [isBank, bankTypes]);
  const keyLabel = (selectedType && MAPPING_KEY_LABELS[selectedType.name]) || "Mapping Key";
  const storeNameLabel = selectedType?.name === "Responsible" ? "Responsible" : "Address";
  const hiddenFields = (selectedType && HIDDEN_FIELDS[selectedType.name]) || [];

  const marketOptions = useMemo(() => Array.from(new Set(mappings.map((m) => (m.market ?? "").trim().toUpperCase()).filter(Boolean))).sort(), [mappings]);

  const baseMappings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const bankType = (m: ReconMapping) => bankTypes?.get((m.mappingKey ?? "").trim());
    return mappings.filter((m) =>
      (!isBank || bankView === "all" || bankType(m) === Number(bankView)) &&
      (marketFilter.length === 0 || marketFilter.includes((m.market ?? "").trim().toUpperCase())) &&
      (!q || [m.mappingKey, m.market, m.storeCode, m.storeName, m.account].some((v) => (v ?? "").toLowerCase().includes(q))),
    );
  }, [mappings, search, marketFilter, isBank, bankView, bankTypes]);

  const cellValue = (m: ReconMapping, field: string) => String(m[field as keyof ReconMapping] ?? "").trim().toUpperCase();
  const dupCount = (field: string) => { const counts = baseMappings.reduce((map, m) => (cellValue(m, field) ? map.set(cellValue(m, field), (map.get(cellValue(m, field)) ?? 0) + 1) : map), new Map<string, number>()); return [...counts.values()].filter((c) => c > 1).length; };

  const filteredMappings = useMemo(() => {
    if (dupColumns.length === 0) return baseMappings;
    const value = (m: ReconMapping) => dupColumns.map((field) => cellValue(m, field)).join("|");
    const counts = baseMappings.reduce((map, m) => map.set(value(m), (map.get(value(m)) ?? 0) + 1), new Map<string, number>());
    return baseMappings.filter((m) => dupColumns.every((field) => cellValue(m, field)) && (counts.get(value(m)) ?? 0) > 1).sort((a, b) => value(a).localeCompare(value(b), undefined, { numeric: true }) || (a.effectiveFrom ?? "").localeCompare(b.effectiveFrom ?? ""));
  }, [baseMappings, dupColumns]);

  const dupValues = dupColumns.length === 0 ? 0 : new Set(filteredMappings.map((m) => dupColumns.map((field) => cellValue(m, field)).join("|"))).size;
  const pair = (m: ReconMapping) => `${cellValue(m, "mappingKey")}|${cellValue(m, "storeCode")}`;
  const pairCounts = useMemo(() => mappings.reduce((map, m) => map.set(pair(m), (map.get(pair(m)) ?? 0) + 1), new Map<string, number>()), [mappings]);
  const dupText = (m: ReconMapping) => ((pairCounts.get(pair(m)) ?? 0) > 1 ? `Yes (${pairCounts.get(pair(m))})` : "");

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
  const dupOptions = exportFields.filter(([field]) => field !== "market" && field !== "effectiveFrom" && field !== "effectiveTo");

  const handleExport = () => {
    if (!selectedType) return;
    const rows = filteredMappings.map((m) => ({ ...Object.fromEntries(exportFields.map(([field]) => [field, field === "effectiveFrom" || field === "effectiveTo" ? (m[field] as string | null)?.slice(0, 10) ?? "" : m[field] ?? ""])), duplicate: dupText(m) }));
    exportToExcel(rows, [...exportFields.map(([field]) => field as string), "duplicate"], { ...Object.fromEntries(exportFields), duplicate: "Duplicate" }, { sheetName: selectedType.name, fileName: `${selectedType.name} Mapping` });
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
      setDupColumns([]);
      await loadMappings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete mappings.");
    } finally {
      setDeletingAll(false);
    }
  };

  const columns = useMemo(() => ([
    { key: "mappingKey", header: keyLabel, className: "whitespace-nowrap", accessor: (r) => <span className="font-mono text-xs">{r.mappingKey}</span> },
    { key: "bankType", header: "Type", className: "whitespace-nowrap", accessor: (r) => { const type = bankTypes?.get((r.mappingKey ?? "").trim()); return type ? <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${type === 2 ? "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"}`}>{type === 2 ? "Card" : "Cash"}</span> : "—"; } },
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
  ] as Column<ReconMapping>[]).filter((column) => !hiddenFields.includes(column.key) && (column.key !== "bankType" || isBank) && (column.key !== "actions" || access.edit || access.remove)), [keyLabel, storeNameLabel, selectedType?.name, access.edit, access.remove, isBank, bankTypes]);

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

  const storeSuggestions = useMemo(() => { const map = new Map<string, string>(); umStores.forEach((s) => s.techId && map.set(s.techId.trim().toUpperCase(), [s.marketName, s.address || s.name].filter(Boolean).join(" · "))); mappings.forEach((m) => { const code = (m.storeCode ?? "").trim().toUpperCase(); if (code && !map.has(code)) map.set(code, [m.market, m.storeName].filter(Boolean).join(" · ")); }); return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })); }, [umStores, mappings]);
  const marketSuggestions = useMemo(() => [...new Set([...umStores.map((s) => (s.marketName ?? "").trim().toUpperCase()), ...marketOptions].filter(Boolean))].sort(), [umStores, marketOptions]);
  const pickStore = (code: string) => { const store = umStores.find((s) => (s.techId ?? "").trim().toUpperCase() === code); if (store) return { market: (store.marketName ?? "").toUpperCase(), storeName: store.address || store.name }; const mapping = mappings.find((m) => (m.storeCode ?? "").trim().toUpperCase() === code); return mapping ? { market: mapping.market ?? "", storeName: mapping.storeName ?? "" } : null; };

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
            </DropdownMenuContent>
          </DropdownMenu>
          {access.removeAll && <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setDeleteAllText(""); setDeleteAllOpen(true); }} disabled={filteredMappings.length === 0}>
            <Trash2 className="mr-1.5 h-4 w-4" /> Delete All ({filteredMappings.length})
          </Button>}
          {access.add && <Button size="sm" onClick={openAdd} disabled={!mappingTypeId}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Mapping
          </Button>}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} />
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={mappingTypeId} onValueChange={(value) => { setMappingTypeId(value); setBankView("all"); setSearch(""); setMarketFilter([]); setDupColumns([]); }}>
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
        {isBank && (
          <Select value={bankView} onValueChange={setBankView}>
            <SelectTrigger className="h-9 w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {BANK_VIEWS.map(([view, label]) => <SelectItem key={view} value={view}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <MultiSelect options={marketOptions.map((market) => ({ value: market, label: market }))} value={marketFilter} onChange={setMarketFilter} placeholder="All markets" className="w-56" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${keyLabel.toLowerCase()}, market, store...`}
          className="h-9 min-w-[220px] flex-1"
        />
        <div className={`flex h-9 items-center rounded-md border pl-2.5 ${dupColumns.length > 0 ? "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/10" : "bg-background"}`}>
          <Copy className={`h-4 w-4 shrink-0 ${dupColumns.length > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-48 justify-between px-2 font-normal hover:bg-transparent">
                <span className={`truncate ${dupColumns.length ? "" : "text-muted-foreground"}`}>{dupColumns.length ? dupOptions.filter(([field]) => dupColumns.includes(field)).map(([, label]) => label).join(" + ") : "Find duplicates"}</span>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {dupOptions.map(([field, label]) => (
                <DropdownMenuCheckboxItem key={field} checked={dupColumns.includes(field)} onSelect={(e) => e.preventDefault()} onCheckedChange={(checked) => setDupColumns((prev) => (checked ? [...prev, field] : prev.filter((f) => f !== field)))}>
                  <span className="flex-1">{label}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{dupCount(field)}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {dupColumns.length > 0 && (
            <>
              <span className={`mr-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${dupValues ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}`}>{dupValues ? `${dupValues} ${dupColumns.length > 1 ? "combinations" : "values"} · ${filteredMappings.length} rows` : "No duplicates"}</span>
              <Button variant="ghost" size="icon" className="mr-0.5 h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => setDupColumns([])}>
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
                    list={field === "storeCode" || field === "market" ? `mapping-${field}-list` : undefined}
                    onChange={(e) => { const value = field === "storeCode" ? e.target.value.toUpperCase() : e.target.value; setForm({ ...form, [field]: value, ...(field === "storeCode" ? Object.fromEntries(Object.entries(pickStore(value) ?? {}).filter(([, v]) => v)) : {}) }); }}
                    className="h-9"
                  />
                  {field === "storeCode" && <datalist id="mapping-storeCode-list">{storeSuggestions.map(([code, info]) => <option key={code} value={code}>{info}</option>)}</datalist>}
                  {field === "market" && <datalist id="mapping-market-list">{marketSuggestions.map((market) => <option key={market} value={market} />)}</datalist>}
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
