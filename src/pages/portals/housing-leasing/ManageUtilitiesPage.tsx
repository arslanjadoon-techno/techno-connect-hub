import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { MultiSelect } from "@/components/multi-select";
import { Download, Eye, EyeOff, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { housingLeasingService } from "@/services/portals/housing-leasing";
import { marketsService } from "@/services/user-manager";
import { exportToExcel } from "@/lib/excel-export";
import { useCanWrite } from "@/lib/housing-leasing-permissions";
import { HOUSING_UTILITY_TYPES } from "@/services/portals/housing-leasing/types";
import type { HousingUtilityRow } from "@/services/portals/housing-leasing/types";

/**
 * One tab of the user's existing Google-Sheet "Mastersheet" (Electricity,
 * Water & Sewer, Gas, Internet, Dumpster, Renters Insurance) per utility
 * type, across every house at once - not scoped to a single unit's detail
 * page like Appliances is. A house with no saved row for the selected type
 * still shows up (blank fields) so it can be filled in for the first time.
 */
export default function ManageUtilitiesPage() {
  const canWrite = useCanWrite("housingleasing.edit_utilities");

  const [utilityType, setUtilityType] = useState<string>(HOUSING_UTILITY_TYPES[0]);
  const [marketOptions, setMarketOptions] = useState<{ value: string; label: string }[]>([]);
  const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);
  const [codeFilter, setCodeFilter] = useState("");
  const [rows, setRows] = useState<HousingUtilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  const [editRow, setEditRow] = useState<HousingUtilityRow | null>(null);
  const [editForm, setEditForm] = useState<Partial<HousingUtilityRow>>({});
  const [isAdding, setIsAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    marketsService.getAll().then((res) => {
      if (!res.success) return;
      setMarketOptions(
        res.data
          .map((m) => ({ value: String(m.id), label: m.name }))
          .sort((a, b) => a.label.localeCompare(b.label)),
      );
    });
  }, []);

  const loadRows = async () => {
    setLoading(true);
    try {
      const marketIds = selectedMarkets.map((v) => Number(v));
      const data = await housingLeasingService.getHousingUtilities(utilityType, marketIds);
      setRows(data);
    } catch (error) {
      toast.error((error as Error).message || "Failed to load utilities");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilityType, selectedMarkets]);

  const toggleReveal = (unitId: number) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const openEdit = (row: HousingUtilityRow) => {
    setIsAdding(false);
    setEditRow(row);
    setEditForm({ ...row });
  };

  const openAdd = () => {
    setIsAdding(true);
    setEditRow(null);
    setEditForm({});
  };

  const closeDialog = () => {
    setEditRow(null);
    setIsAdding(false);
  };

  const handleSave = async () => {
    const unitId = isAdding ? editForm.unitId : editRow?.unitId;
    if (!unitId) return;
    setSaving(true);
    try {
      await housingLeasingService.saveHousingUtility({
        unitId,
        utilityType,
        vendor: editForm.vendor ?? null,
        accountNumber: editForm.accountNumber ?? null,
        username: editForm.username ?? null,
        password: editForm.password ?? null,
        autoPay: editForm.autoPay ?? null,
        accName: editForm.accName ?? null,
        contractRate: editForm.contractRate ?? null,
        expiry: editForm.expiry ?? null,
        // Status isn't editable from this page - omitting it leaves the
        // current value unchanged (see SaveHousingUtilityRequest.isActive).
      });
      toast.success("Utility saved.");
      closeDialog();
      loadRows();
    } catch (error) {
      toast.error((error as Error).message || "Failed to save utility");
    } finally {
      setSaving(false);
    }
  };

  const EXPORT_COLUMNS = [
    "status",
    "code",
    "marketName",
    "address",
    "vendor",
    "accountNumber",
    "username",
    "autoPay",
    "accName",
    "contractRate",
    "expiry",
  ];
  const EXPORT_HEADER_MAP: Record<string, string> = {
    status: "Status",
    code: "Code",
    marketName: "Market",
    address: "Address",
    vendor: "Vendor",
    accountNumber: "Account Number",
    username: "User Name",
    autoPay: "Auto Pay",
    accName: "Acc Name",
    contractRate: "Contract Rate",
    expiry: "Expiry",
  };

  const handleExport = () => {
    exportToExcel(
      sortedRows.map((r) => ({ ...r, status: r.isActive ? "Active" : "Inactive" })) as unknown as Record<string, unknown>[],
      EXPORT_COLUMNS,
      EXPORT_HEADER_MAP,
      { sheetName: utilityType, fileName: `Utilities_${utilityType.replace(/\s+/g, "_")}` },
    );
  };

  const sortedRows = useMemo(() => {
    const filter = codeFilter.trim().toLowerCase();
    return [...rows]
      .filter((r) => !filter || (r.code ?? "").toLowerCase().includes(filter))
      .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""));
  }, [rows, codeFilter]);

  const houseOptions = useMemo(
    () =>
      [...rows]
        .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""))
        .map((r) => ({ value: String(r.unitId), label: `${r.code || r.unitName} — ${r.address || ""}` })),
    [rows],
  );

  return (
    <div className="animate-fade-in space-y-4 pb-8">
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Utility Type</Label>
            <Select value={utilityType} onValueChange={setUtilityType}>
              <SelectTrigger className="h-10 w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOUSING_UTILITY_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-64 space-y-1">
            <Label className="text-xs text-muted-foreground">Market</Label>
            <MultiSelect
              options={marketOptions}
              value={selectedMarkets}
              onChange={setSelectedMarkets}
              placeholder="All Markets"
            />
          </div>
          <div className="w-48 space-y-1">
            <Label className="text-xs text-muted-foreground">Code</Label>
            <Input
              className="h-10"
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value)}
              placeholder="Search code..."
            />
          </div>
          <Button variant="outline" className="h-10" onClick={handleExport} disabled={rows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> Export
          </Button>
          <Button className="h-10" disabled={!canWrite} onClick={openAdd}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Utility
          </Button>
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="bg-muted/50">
            <tr>
              {[
                "Status",
                "Code",
                "Market",
                "Address",
                "Vendor",
                "Account Number",
                "User Name",
                "Password",
                "Auto Pay",
                "Acc Name",
                "Contract Rate",
                "Expiry",
                "",
              ].map(
                (h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr>
                <td colSpan={13} className="px-3 py-8 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : sortedRows.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-3 py-8 text-center text-muted-foreground">
                  No houses found.
                </td>
              </tr>
            ) : (
              sortedRows.map((r) => (
                <tr key={r.unitId} className="hover:bg-muted/30">
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex h-7 w-[104px] items-center justify-center rounded-md px-2.5 text-xs font-semibold text-white ${
                        r.isActive ? "bg-green-500" : "bg-red-400"
                      }`}
                    >
                      {r.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium">{r.code || "—"}</td>
                  <td className="px-3 py-2">{r.marketName || "—"}</td>
                  <td className="px-3 py-2">{r.address || "—"}</td>
                  <td className="px-3 py-2">{r.vendor || "—"}</td>
                  <td className="px-3 py-2">{r.accountNumber || "—"}</td>
                  <td className="px-3 py-2">{r.username || "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span>{r.password ? (revealed.has(r.unitId) ? r.password : "••••••••") : "—"}</span>
                      {r.password && (
                        <button
                          type="button"
                          onClick={() => toggleReveal(r.unitId)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          {revealed.has(r.unitId) ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">{r.autoPay || "—"}</td>
                  <td className="px-3 py-2">{r.accName || "—"}</td>
                  <td className="px-3 py-2">{r.contractRate || "—"}</td>
                  <td className="px-3 py-2">{r.expiry ? r.expiry.slice(0, 10) : "—"}</td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="outline" disabled={!canWrite} onClick={() => openEdit(r)}>
                      Edit
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Dialog open={!!editRow || isAdding} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {isAdding ? `Add ${utilityType}` : `Edit ${utilityType} — ${editRow?.code || editRow?.unitName}`}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {isAdding && (
              <div className="col-span-2 space-y-1">
                <Label>House</Label>
                <Select
                  value={editForm.unitId ? String(editForm.unitId) : ""}
                  onValueChange={(v) => setEditForm((f) => ({ ...f, unitId: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a house" />
                  </SelectTrigger>
                  <SelectContent>
                    {houseOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label>Vendor</Label>
              <Input
                value={editForm.vendor ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, vendor: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Account Number</Label>
              <Input
                value={editForm.accountNumber ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, accountNumber: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>User Name</Label>
              <Input
                value={editForm.username ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Password</Label>
              <Input
                type="text"
                value={editForm.password ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Auto Pay</Label>
              <Input
                value={editForm.autoPay ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, autoPay: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Acc Name</Label>
              <Input
                value={editForm.accName ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, accName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Contract Rate</Label>
              <Input
                value={editForm.contractRate ?? ""}
                onChange={(e) => setEditForm((f) => ({ ...f, contractRate: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Expiry</Label>
              <Input
                type="date"
                value={editForm.expiry ? editForm.expiry.slice(0, 10) : ""}
                onChange={(e) => setEditForm((f) => ({ ...f, expiry: e.target.value || null }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving || (isAdding && !editForm.unitId)}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
