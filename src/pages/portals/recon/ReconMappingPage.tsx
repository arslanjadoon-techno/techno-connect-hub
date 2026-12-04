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
import { storesService } from "@/services/user-manager/stores.service";
import { Download, Link2, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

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
  const [mappings, setMappings] = useState<ReconMapping[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ReconMappingRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReconMapping | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stores, setStores] = useState<Map<string, { name: string; marketName?: string }>>(new Map());

  useEffect(() => {
    storesService
      .getStoreDropdownList()
      .then((response) => setStores(new Map((response.data ?? []).filter((x) => x.techId).map((x) => [x.techId!.trim().toUpperCase(), { name: x.name, marketName: x.marketName }]))))
      .catch(() => toast.error("Failed to load stores."));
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
    return mappings.filter((m) =>
      (marketFilter === "all" || (m.market ?? "").trim().toUpperCase() === marketFilter) &&
      (!q || [m.mappingKey, m.market, m.storeCode, m.storeName, m.account].some((v) => (v ?? "").toLowerCase().includes(q))),
    );
  }, [mappings, search, marketFilter]);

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
  ] as [string, string, string][]).filter(([field]) => !hiddenFields.includes(field) && ((field !== "storeName" && field !== "market") || selectedType?.name === "Responsible"));

  const handleDownloadTemplate = () => {
    if (!selectedType) return;
    const headers = templateFields.map(([, header]) => header);
    exportToExcel([Object.fromEntries(templateFields.map(([, header, sample]) => [header, sample]))], headers, Object.fromEntries(headers.map((h) => [h, h])), { sheetName: selectedType.name, fileName: `${selectedType.name} Mapping Template` });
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
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteTarget(r)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ] as Column<ReconMapping>[]).filter((column) => !hiddenFields.includes(column.key)), [keyLabel, storeNameLabel, selectedType?.name]);

  const techIdOptions = useMemo(() => [...stores.entries()].map(([techId, store]) => <option key={techId} value={techId}>{store.name} - {store.marketName}</option>), [stores]);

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
  ] as [keyof ReconMappingRequest, string][]).filter(([field]) => !hiddenFields.includes(field) && ((field !== "storeName" && field !== "market") || selectedType?.name === "Responsible"));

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
          <Button variant="outline" size="sm" onClick={handleDownloadTemplate} disabled={!selectedType}>
            <Download className="mr-1.5 h-4 w-4" /> Download Template
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={!selectedType || uploading}>
            {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />} Upload Excel
          </Button>
          <Button size="sm" onClick={openAdd} disabled={!mappingTypeId}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Mapping
          </Button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} />
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={mappingTypeId} onValueChange={(value) => { setMappingTypeId(value); setSearch(""); setMarketFilter("all"); }}>
          <SelectTrigger className="h-9 w-48">
            <SelectValue placeholder="Select vendor" />
          </SelectTrigger>
          <SelectContent>
            {mappingTypes.map((type) => (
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
                    list={field === "storeCode" ? "recon-tech-ids" : undefined}
                    value={String(form[field] ?? "")}
                    onChange={(e) => setForm({ ...form, [field]: field === "storeCode" ? e.target.value.toUpperCase() : e.target.value })}
                    className="h-9"
                  />
                  {field === "storeCode" && form.storeCode?.trim() && selectedType?.name !== "Responsible" && !stores.has(form.storeCode.trim().toUpperCase()) && (
                    <p className="text-xs text-destructive">TECH ID not found in User Manager.</p>
                  )}
                </div>
              ))}
              {selectedType?.name !== "Responsible" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Store Name</Label>
                    <Input value={stores.get(form.storeCode?.trim().toUpperCase() ?? "")?.name ?? ""} disabled className="h-9" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Market</Label>
                    <Input value={stores.get(form.storeCode?.trim().toUpperCase() ?? "")?.marketName ?? ""} disabled className="h-9" />
                  </div>
                </div>
              )}
              <datalist id="recon-tech-ids">{techIdOptions}</datalist>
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
    </div>
  );
}
