import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/data-table";
import { Home, Plus, Loader2, Pencil, Trash2, FileUp, Download } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { housingLeasingService } from "@/services/portals/housing-leasing";
import BulkUploadCard from "./components/BulkUploadCard";

// Must match HouseImportExcelTemplate (Enums/HousingLeaseEnums.cs).
const HOUSE_IMPORT_COLUMNS = ["CODE", "Address", "Phone", "State", "Market", "District"];

function downloadHouseImportTemplate() {
  const worksheet = XLSX.utils.aoa_to_sheet([HOUSE_IMPORT_COLUMNS]);
  worksheet["!cols"] = HOUSE_IMPORT_COLUMNS.map((h) => ({ wch: h === "Address" ? 40 : 16 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Houses");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "Housing_Template_Import_Houses.xlsx",
  );
}
import { StatesApi } from "@/lib/api/client";
import { housesService } from "@/services/portals/commission";
import { HouseForm, type House, type State } from "@/pages/portals/commission/house-form";
import { useCanWrite } from "@/lib/housing-leasing-permissions";

/**
 * Owns full Add/Edit/Delete for the House registry (/api/houses/*, shared
 * with the Commission portal's Houses page) directly on this page - reusing
 * the same add/edit form (HouseForm, see house-form.tsx) rather than a second,
 * divergent copy of it. Purely about the property registry itself (address,
 * phone, State/Market/District) - lease status/management already lives on
 * "Manage Housing Leasing" and isn't duplicated here.
 */
export default function ManagePropertiesPage() {
  const navigate = useNavigate();
  const canWrite = useCanWrite("housingleasing.show_manage_properties");

  const [houses, setHouses] = useState<House[]>([]);
  const [states, setStates] = useState<State[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<House | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [housesRes, statesRes] = await Promise.all([
        housesService.getAll(),
        StatesApi.getAll(),
      ]);
      setHouses(housesRes.success ? housesRes.data : []);
      setStates(statesRes.success ? statesRes.data : []);
      if (!housesRes.success) {
        toast.error(housesRes.message || "Failed to load houses");
      }
    } catch (error) {
      console.error("Error fetching houses:", error);
      toast.error("Failed to load houses");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const unitLabel = (h: House) => h.number || h.address || `#${h.id}`;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return houses;
    return houses.filter((h) =>
      [h.number, h.address, h.phone, h.state?.name ?? h.stateName, h.district?.name ?? h.districtName, h.market?.name ?? h.marketName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [houses, search]);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (house: House) => {
    setEditing(house);
    setFormOpen(true);
  };

  const handleSave = async (formData: {
    number: string;
    address: string;
    phone: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => {
    setSaving(true);
    try {
      const res = editing
        ? await housesService.update({
            id: editing.id,
            number: formData.number,
            name: formData.address,
            address: formData.address,
            email: "",
            phone: formData.phone,
            stateId: formData.stateId,
            districtId: formData.districtId,
            marketId: formData.marketId,
          })
        : await housesService.add({
            number: formData.number,
            name: formData.address,
            address: formData.address,
            email: "",
            phone: formData.phone,
            stateId: formData.stateId,
            districtId: formData.districtId,
            marketId: formData.marketId,
          });
      if (res.success) {
        toast.success(res.message || (editing ? "Property updated successfully" : "Property added successfully"));
        setFormOpen(false);
        setEditing(null);
        fetchData();
      } else {
        toast.error(res.message || "Could not save property");
      }
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (house: House) => {
    if (!window.confirm(`Delete property ${unitLabel(house)}?`)) return;
    setDeletingId(house.id);
    try {
      const res = await housesService.delete(house.id);
      if (res.success) {
        toast.success(res.message || "Property deleted successfully");
        fetchData();
      } else {
        toast.error(res.message || "Could not delete property");
      }
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

  const columns: Column<House>[] = [
    {
      key: "unit",
      header: "Code",
      accessor: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Home className="h-3.5 w-3.5" />
          </div>
          <div className="font-medium">{unitLabel(r)}</div>
        </div>
      ),
      searchValue: (r) => unitLabel(r),
    },
    { key: "address", header: "Address", accessor: (r) => r.address || "—" },
    {
      key: "state",
      header: "State",
      accessor: (r) => r.state?.name ?? r.stateName ?? "—",
    },
    {
      key: "district",
      header: "District",
      accessor: (r) => r.district?.name ?? r.districtName ?? "—",
    },
    {
      key: "market",
      header: "Market",
      accessor: (r) => r.market?.name ?? r.marketName ?? "—",
    },
    ...(canWrite
      ? [
          {
            key: "actions",
            header: "",
            accessor: (r: House) => (
              <div className="flex justify-end gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Edit"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(r);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Delete"
                  disabled={deletingId === r.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(r);
                  }}
                >
                  {deletingId === r.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  )}
                </Button>
              </div>
            ),
          } satisfies Column<House>,
        ]
      : []),
  ];

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Home className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">Manage Properties</h1>
            <p className="text-sm text-muted-foreground">
              Properties available for employee housing leases
            </p>
          </div>
        </div>
        {canWrite && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp className="mr-1.5 h-4 w-4" /> Import Houses
            </Button>
            <Button size="sm" onClick={openAdd}>
              <Plus className="mr-1.5 h-4 w-4" /> Add Property
            </Button>
          </div>
        )}
      </div>

      <Card className="p-4 flex flex-wrap gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by address, phone, market, district..."
          className="h-9 min-w-[260px] flex-1"
        />
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Loading properties...</p>
          </div>
        ) : (
          <DataTable<House>
            rows={filtered}
            columns={columns}
            hideSearch
            stickyHeader
            rowKey={(r) => String(r.id)}
            onRowClick={(r) => {
              navigate(`/housing-leasing/detail/${r.id}`);
              window.scrollTo(0, 0);
            }}
          />
        )}
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          if (saving) return;
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
      >
        <DialogContent className="max-w-lg" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Property" : "Add Property"}</DialogTitle>
          </DialogHeader>
          <HouseForm initial={editing} states={states} isSaving={saving} onSave={handleSave} />
          <DialogFooter />
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Import Houses from Excel</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            One row per house. A CODE that already exists updates that house; a new CODE creates
            one. Market, District and State must match names in Market Structure (State can be left
            blank if the market already has one).
          </p>
          <BulkUploadCard
            bare
            title=""
            keyLabel="Code"
            canUpload
            onUpload={(file) => housingLeasingService.importHouses(file)}
            onUploaded={fetchData}
            extraAction={
              <Button variant="outline" className="h-11" onClick={downloadHouseImportTemplate}>
                <Download className="mr-1.5 h-4 w-4" /> Download Template
              </Button>
            }
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
