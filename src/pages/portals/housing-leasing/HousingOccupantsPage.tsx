import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import { MultiSelect } from "@/components/multi-select";
import { Users, Loader2, Plus, X, Download, RefreshCw, Pencil } from "lucide-react";
import { toast } from "sonner";
import { housingLeasingService, type HousingOccupant } from "@/services/portals/housing-leasing";
import { usersService } from "@/services/user-manager/users.service";
import { usersApi } from "@/lib/api/client";
import type { BackendUser, ManagerCandidate, House } from "@/lib/api/client";
import { housesService } from "@/services/portals/commission";
import { useCanShow, useCanWrite } from "@/lib/housing-leasing-permissions";
import { exportToExcel } from "@/lib/excel-export";

const STATUS_FILTER_OPTIONS = ["All", "Active", "Moved Out"];

/**
 * Standalone Occupants page (sidebar item, not reached by drilling into a
 * lease) - pick one or more houses, then view their combined occupant
 * history (current + past, with move-in/move-out date ranges) in one table,
 * distinguished by a House column. Add/Shift/Remove still act on a single
 * occupant/house at a time - Add gets its own house picker when more than
 * one house is selected. A lease detail page can deep-link here with
 * ?unitId= to pre-select a single house.
 */
export default function HousingOccupantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const unitIdParam = searchParams.get("unitId");
  const selectedUnitIds = useMemo(
    () =>
      (unitIdParam ?? "")
        .split(",")
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v)),
    [unitIdParam],
  );

  const canShowOccupants = useCanShow("housingleasing.edit_occupants");
  const canWriteOccupants = useCanWrite("housingleasing.edit_occupants");

  const [loadingHouses, setLoadingHouses] = useState(true);
  const [occupants, setOccupants] = useState<HousingOccupant[]>([]);
  const [loadingOccupants, setLoadingOccupants] = useState(false);
  const [addingOccupant, setAddingOccupant] = useState(false);
  const [addTargetUnitId, setAddTargetUnitId] = useState("");
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [employeeResults, setEmployeeResults] = useState<BackendUser[]>([]);
  const [searchingEmployees, setSearchingEmployees] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<BackendUser | null>(null);
  const [newOccupantMoveIn, setNewOccupantMoveIn] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [newOccupantRemarks, setNewOccupantRemarks] = useState("");
  const [newOccupantPocUserId, setNewOccupantPocUserId] = useState("");
  const [savingOccupant, setSavingOccupant] = useState(false);
  const [houses, setHouses] = useState<House[]>([]);
  const [managersByMarket, setManagersByMarket] = useState<Map<number, ManagerCandidate[]>>(
    new Map(),
  );
  const [togglingPocId, setTogglingPocId] = useState<number | null>(null);
  const [editingOccupant, setEditingOccupant] = useState<HousingOccupant | null>(null);
  const [editPocUserId, setEditPocUserId] = useState<string>("");
  const [shiftingOccupantId, setShiftingOccupantId] = useState<number | null>(null);
  const [shiftTargetUnitId, setShiftTargetUnitId] = useState("");
  const [shiftMoveDate, setShiftMoveDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftRemarks, setShiftRemarks] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Sourced from the Houses registry itself (not from `allLeases`) so every
  // real house shows up here immediately - including one just added on the
  // Manage Houses page that doesn't have a lease row yet. Using leases as the
  // source used to leave brand-new houses out of this list entirely, and
  // (whenever `?unitId=` in the URL referenced a lease that had since been
  // deleted and a lease row happened to exist with an unexpected UnitId) could
  // surface a bogus "Unit 0" option/selection with nothing real behind it.
  const houseLabel = (h: House) => h.number || h.name || h.address || `House #${h.id}`;

  const unitOptions = useMemo(
    () => houses.map((h) => ({ value: String(h.id), label: houseLabel(h) })),
    [houses],
  );
  const unitNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const h of houses) map.set(h.id, houseLabel(h));
    return map;
  }, [houses]);

  const marketIdByUnitId = useMemo(() => {
    const map = new Map<number, number>();
    // The API nests this as market: { id, name } (HouseResponse), not a flat
    // marketId - reading only h.marketId left this map empty for every house,
    // which silently skipped fetching any market managers at all.
    for (const h of houses) {
      const marketId = h.market?.id ?? h.marketId;
      if (marketId != null) map.set(h.id, marketId);
    }
    return map;
  }, [houses]);

  const loadHouses = useCallback(async () => {
    setLoadingHouses(true);
    try {
      const res = await housesService.getAll();
      setHouses(res.success ? res.data : []);
    } catch (error) {
      console.error("Error loading houses:", error);
    } finally {
      setLoadingHouses(false);
    }
  }, []);

  useEffect(() => {
    loadHouses();
  }, [loadHouses]);

  // Drop any selected house id that doesn't match a real house once the
  // registry has loaded - a stale/bookmarked `?unitId=` (or one left over
  // from before a house was deleted) used to surface as an unresolvable
  // "Unit 0"-style chip and heading with nothing real behind it.
  useEffect(() => {
    if (loadingHouses) return;
    const validIds = new Set(houses.map((h) => h.id));
    const filtered = selectedUnitIds.filter((id) => validIds.has(id));
    if (filtered.length !== selectedUnitIds.length) {
      setSearchParams(filtered.length ? { unitId: filtered.join(",") } : {}, { replace: true });
    }
  }, [loadingHouses, houses, selectedUnitIds, setSearchParams]);

  // Market managers are fetched per market (not per house) and cached, since
  // several houses can share a market - see GetMarketManagers / users/market-managers.
  // Besides the houses selected in the top filter, this also needs the market
  // of whichever house is picked in the Add/Shift dialogs - that house can be
  // outside the current filter selection (the House picker there lists every
  // house), and without this its Point of Contact dropdown found no managers.
  useEffect(() => {
    const addTargetId = addingOccupant ? Number(addTargetUnitId) : NaN;
    const shiftTargetId = shiftingOccupantId != null ? Number(shiftTargetUnitId) : NaN;
    const relevantUnitIds = [
      ...selectedUnitIds,
      ...(Number.isFinite(addTargetId) ? [addTargetId] : []),
      ...(Number.isFinite(shiftTargetId) ? [shiftTargetId] : []),
    ];
    const marketIds = Array.from(
      new Set(
        relevantUnitIds
          .map((id) => marketIdByUnitId.get(id))
          .filter((v): v is number => v != null),
      ),
    );
    const missing = marketIds.filter((id) => !managersByMarket.has(id));
    if (missing.length === 0) return;
    Promise.all(
      missing.map((id) =>
        usersApi
          .getMarketManagers(id)
          .then((res) => [id, res.data ?? []] as [number, ManagerCandidate[]])
          .catch(() => [id, []] as [number, ManagerCandidate[]]),
      ),
    ).then((entries) => {
      setManagersByMarket((prev) => {
        const next = new Map(prev);
        for (const [id, list] of entries) next.set(id, list);
        return next;
      });
    });
  }, [
    selectedUnitIds,
    addingOccupant,
    addTargetUnitId,
    shiftingOccupantId,
    shiftTargetUnitId,
    marketIdByUnitId,
    managersByMarket,
  ]);

  const filteredOccupants = occupants.filter((o) => {
    if (statusFilter === "All") return true;
    const isActive = o.moveOutDate == null;
    return statusFilter === "Active" ? isActive : !isActive;
  });

  const handleExport = () => {
    exportToExcel(
      filteredOccupants.map((o) => ({
        house: unitNameById.get(o.unitId) ?? `Unit ${o.unitId}`,
        name: o.employeeName ?? `User #${o.userId}`,
        email: o.employeePersonalEmail ?? "",
        empId: o.userId,
        phone: o.employeePhone ?? "",
        poc: o.pointOfContactName ?? "—",
        moveIn: o.moveInDate?.slice(0, 10) ?? "",
        moveOut: o.moveOutDate?.slice(0, 10) ?? "",
        status: o.status ?? (o.moveOutDate == null ? "Active" : "Moved Out"),
        remarks: o.remarks ?? "",
      })),
      ["house", "name", "email", "empId", "phone", "poc", "moveIn", "moveOut", "status", "remarks"],
      {
        house: "House",
        name: "Name",
        email: "Personal Email",
        empId: "Emp ID",
        phone: "Phone Number",
        poc: "POC",
        moveIn: "Move In",
        moveOut: "Move Out",
        status: "Status",
        remarks: "Remarks",
      },
      {
        sheetName: "Occupants",
        fileName:
          selectedUnitIds.length === 1
            ? `Occupants_${unitNameById.get(selectedUnitIds[0]) ?? selectedUnitIds[0]}`
            : "Occupants_Combined",
      },
    );
  };

  const loadOccupants = useCallback(async () => {
    if (selectedUnitIds.length === 0) {
      setOccupants([]);
      return;
    }
    setLoadingOccupants(true);
    try {
      const results = await Promise.all(
        selectedUnitIds.map((id) => housingLeasingService.getHousingOccupants(id)),
      );
      setOccupants(results.flat());
    } catch (error) {
      console.error("Error loading occupants:", error);
    } finally {
      setLoadingOccupants(false);
    }
  }, [selectedUnitIds]);

  useEffect(() => {
    loadOccupants();
  }, [loadOccupants]);

  // Debounced whole-database employee search, same pattern as the user search
  // bar on AssignPermissionsPage (GET /api/users/search?search=).
  useEffect(() => {
    const trimmed = employeeQuery.trim();
    if (!trimmed) {
      setEmployeeResults([]);
      return;
    }
    setSearchingEmployees(true);
    const timer = setTimeout(async () => {
      try {
        const res = await usersService.search(trimmed);
        const list = Array.isArray(res) ? res : (res as { data?: BackendUser[] })?.data ?? [];
        setEmployeeResults(list);
      } catch (error) {
        console.error("Failed to search employees:", error);
        setEmployeeResults([]);
      } finally {
        setSearchingEmployees(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [employeeQuery]);

  const resetAddOccupantForm = () => {
    setAddingOccupant(false);
    setAddTargetUnitId("");
    setEmployeeQuery("");
    setEmployeeResults([]);
    setSelectedEmployee(null);
    setNewOccupantMoveIn(new Date().toISOString().slice(0, 10));
    setNewOccupantRemarks("");
    setNewOccupantPocUserId("");
  };

  const startAddOccupant = () => {
    setAddingOccupant(true);
    setAddTargetUnitId(selectedUnitIds.length === 1 ? String(selectedUnitIds[0]) : "");
  };

  const handleAddOccupant = async () => {
    const targetUnitId = Number(addTargetUnitId);
    if (!selectedEmployee || !Number.isFinite(targetUnitId)) {
      toast.error("Pick a house and an employee first.");
      return;
    }
    setSavingOccupant(true);
    try {
      await housingLeasingService.addHousingOccupant({
        unitId: targetUnitId,
        userId: selectedEmployee.id,
        moveInDate: newOccupantMoveIn,
        remarks: newOccupantRemarks || null,
        pointOfContactUserId: newOccupantPocUserId ? Number(newOccupantPocUserId) : null,
      });
      toast.success(`${selectedEmployee.fullName} added as an occupant.`);
      resetAddOccupantForm();
      loadOccupants();
    } catch (error) {
      toast.error((error as Error).message || "Failed to add occupant.");
    } finally {
      setSavingOccupant(false);
    }
  };

  const resetShiftForm = () => {
    setShiftingOccupantId(null);
    setShiftTargetUnitId("");
    setShiftMoveDate(new Date().toISOString().slice(0, 10));
    setShiftRemarks("");
  };

  const handleShiftOccupant = async (occupant: HousingOccupant) => {
    const newUnitId = Number(shiftTargetUnitId);
    if (!Number.isFinite(newUnitId) || newUnitId <= 0) {
      toast.error("Pick a destination unit first.");
      return;
    }
    setSavingOccupant(true);
    try {
      await housingLeasingService.shiftHousingOccupant({
        occupantId: occupant.id,
        newUnitId,
        moveDate: shiftMoveDate,
        remarks: shiftRemarks || null,
      });
      toast.success(`${occupant.employeeName ?? "Employee"} shifted successfully.`);
      resetShiftForm();
      loadOccupants();
    } catch (error) {
      toast.error((error as Error).message || "Failed to shift occupant.");
    } finally {
      setSavingOccupant(false);
    }
  };

  const handleRemoveOccupant = async (occupant: HousingOccupant) => {
    if (!window.confirm(`Remove ${occupant.employeeName ?? "this employee"} from this unit?`))
      return;
    setSavingOccupant(true);
    try {
      await housingLeasingService.removeHousingOccupant({
        occupantId: occupant.id,
        moveOutDate: new Date().toISOString().slice(0, 10),
      });
      toast.success("Occupant removed.");
      loadOccupants();
    } catch (error) {
      toast.error((error as Error).message || "Failed to remove occupant.");
    } finally {
      setSavingOccupant(false);
    }
  };

  const handleSetPoc = async (occupant: HousingOccupant, managerUserId: string) => {
    setTogglingPocId(occupant.id);
    const pointOfContactUserId = managerUserId ? Number(managerUserId) : null;
    try {
      await housingLeasingService.setHousingOccupantPointOfContact({
        occupantId: occupant.id,
        pointOfContactUserId,
      });
      const marketId = marketIdByUnitId.get(occupant.unitId);
      const managerName = marketId
        ? managersByMarket.get(marketId)?.find((m) => m.id === pointOfContactUserId)?.fullName
        : undefined;
      setOccupants((prev) =>
        prev.map((o) =>
          o.id === occupant.id
            ? { ...o, pointOfContactUserId, pointOfContactName: managerName ?? null }
            : o,
        ),
      );
    } catch (error) {
      toast.error((error as Error).message || "Failed to update Point of Contact.");
    } finally {
      setTogglingPocId(null);
    }
  };

  const openEditOccupant = (occupant: HousingOccupant) => {
    setEditingOccupant(occupant);
    setEditPocUserId(occupant.pointOfContactUserId ? String(occupant.pointOfContactUserId) : "");
  };

  const handleSaveEditOccupant = async () => {
    if (!editingOccupant) return;
    await handleSetPoc(editingOccupant, editPocUserId);
    setEditingOccupant(null);
  };

  if (!canShowOccupants) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <p>You don't have access to this page.</p>
      </div>
    );
  }

  // House, Name, Emp ID, Email, Phone, POC, Move In, Move Out, Status, Remarks (+ Actions)
  const colCount = canWriteOccupants ? 11 : 10;

  return (
    <div className="w-full max-w-7xl space-y-4 animate-fade-in pb-8">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold">Occupants</h1>
          <p className="text-sm text-muted-foreground">
            Select one or more houses to view and manage who lives there, current and past
          </p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex items-end gap-2">
          <div className="max-w-md flex-1">
            <div className="mb-1 text-xs font-semibold text-muted-foreground">Houses</div>
            <MultiSelect
              options={unitOptions}
              value={selectedUnitIds.map(String)}
              onChange={(v) => setSearchParams(v.length ? { unitId: v.join(",") } : {})}
              placeholder={loadingHouses ? "Loading houses..." : "Select houses"}
              disabled={loadingHouses}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={loadHouses}
            disabled={loadingHouses}
            title="Refresh house list (e.g. after adding a new house)"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingHouses ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </Card>

      {selectedUnitIds.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Select one or more houses above to view their occupants.
        </Card>
      ) : (
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {selectedUnitIds.length === 1
                ? `${unitNameById.get(selectedUnitIds[0]) ?? `Unit ${selectedUnitIds[0]}`} — Occupant History`
                : `${selectedUnitIds.length} Houses — Combined Occupant History`}
            </h2>
            <div className="flex items-center gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTER_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExport}
                disabled={filteredOccupants.length === 0}
              >
                <Download className="mr-1 h-3.5 w-3.5" /> Export
              </Button>
              {canWriteOccupants && !addingOccupant && (
                <Button size="sm" variant="outline" onClick={startAddOccupant}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Occupant
                </Button>
              )}
            </div>
          </div>

          {addingOccupant && (
            <div className="mb-4 space-y-3 rounded-md border p-3">
              <div>
                <div className="mb-1 text-xs font-semibold text-muted-foreground">House</div>
                <Select value={addTargetUnitId} onValueChange={setAddTargetUnitId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select a house" />
                  </SelectTrigger>
                  <SelectContent>
                    {unitOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="relative">
                <div className="mb-1 text-xs font-semibold text-muted-foreground">Employee</div>
                {selectedEmployee ? (
                  <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                    <span>
                      {selectedEmployee.fullName}{" "}
                      <span className="text-muted-foreground">({selectedEmployee.email})</span>
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={() => setSelectedEmployee(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Input
                      value={employeeQuery}
                      onChange={(e) => setEmployeeQuery(e.target.value)}
                      placeholder="Search employee by name or email..."
                      className="h-9"
                    />
                    {employeeQuery.trim() !== "" && (
                      <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover shadow-md">
                        {searchingEmployees ? (
                          <div className="p-2 text-xs text-muted-foreground">Searching...</div>
                        ) : employeeResults.length === 0 ? (
                          <div className="p-2 text-xs text-muted-foreground">No matches.</div>
                        ) : (
                          employeeResults.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                              onClick={() => {
                                setSelectedEmployee(u);
                                setEmployeeQuery("");
                                setEmployeeResults([]);
                              }}
                            >
                              {u.fullName} <span className="text-muted-foreground">({u.email})</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs font-semibold text-muted-foreground">
                    Move In Date
                  </div>
                  <Input
                    type="date"
                    value={newOccupantMoveIn}
                    onChange={(e) => setNewOccupantMoveIn(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div>
                  <div className="mb-1 text-xs font-semibold text-muted-foreground">Remarks</div>
                  <Input
                    value={newOccupantRemarks}
                    onChange={(e) => setNewOccupantRemarks(e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-muted-foreground">
                  Point of Contact
                </div>
                <Select
                  value={newOccupantPocUserId}
                  onValueChange={setNewOccupantPocUserId}
                  disabled={!addTargetUnitId}
                >
                  <SelectTrigger className="h-9 w-56">
                    <SelectValue placeholder="Select a market manager" />
                  </SelectTrigger>
                  <SelectContent>
                    {(managersByMarket.get(marketIdByUnitId.get(Number(addTargetUnitId)) ?? -1) ?? [])
                      .length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        No market managers found for this house's market.
                      </div>
                    ) : (
                      (managersByMarket.get(marketIdByUnitId.get(Number(addTargetUnitId)) ?? -1) ?? []).map(
                        (m) => (
                          <SelectItem key={m.id} value={String(m.id)}>
                            {m.fullName}
                            {m.title ? ` (${m.title})` : ""}
                          </SelectItem>
                        ),
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={resetAddOccupantForm}>
                  Cancel
                </Button>
                <Button size="sm" onClick={handleAddOccupant} disabled={savingOccupant}>
                  {savingOccupant ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Add"}
                </Button>
              </div>
            </div>
          )}

          {loadingOccupants ? (
            <p className="text-sm text-muted-foreground">Loading occupants...</p>
          ) : filteredOccupants.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {occupants.length === 0
                ? "No occupants recorded for the selected house(s)."
                : "No occupants match this filter."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
                    <th className="whitespace-nowrap px-3 py-2">House</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Emp ID</th>
                    <th className="whitespace-nowrap px-3 py-2">Personal Email</th>
                    <th className="whitespace-nowrap px-3 py-2">Phone Number</th>
                    <th className="px-3 py-2">POC</th>
                    <th className="whitespace-nowrap px-3 py-2">Move In</th>
                    <th className="whitespace-nowrap px-3 py-2">Move Out</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Remarks</th>
                    {canWriteOccupants && <th className="px-3 py-2 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredOccupants.map((o) => {
                    const isActive = o.moveOutDate == null;
                    const otherUnits = houses.filter((h) => h.id !== o.unitId);
                    return (
                      <Fragment key={o.id}>
                        <tr className="border-b last:border-0">
                          <td className="whitespace-nowrap px-3 py-2 font-medium">
                            {unitNameById.get(o.unitId) ?? `Unit ${o.unitId}`}
                          </td>
                          <td className="px-3 py-2">
                            {o.employeeName ?? `User #${o.userId}`}
                          </td>
                          <td className="px-3 py-2">{o.userId}</td>
                          <td className="px-3 py-2">{o.employeePersonalEmail?.trim() || "—"}</td>
                          <td className="whitespace-nowrap px-3 py-2">{o.employeePhone?.trim() || "—"}</td>
                          <td className="px-3 py-2">
                            <span className="text-sm">{o.pointOfContactName ?? ""}</span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">{o.moveInDate?.slice(0, 10)}</td>
                          <td className="whitespace-nowrap px-3 py-2">
                            {o.moveOutDate?.slice(0, 10) ?? "—"}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant="outline"
                              className={
                                isActive
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400"
                                  : "border-border bg-muted text-muted-foreground"
                              }
                            >
                              {o.status ?? (isActive ? "Active" : "Moved Out")}
                            </Badge>
                          </td>
                          <td className="px-3 py-2">{o.remarks ?? "—"}</td>
                          {canWriteOccupants && (
                            <td className="px-3 py-2 text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  title="Edit Occupant"
                                  onClick={() => openEditOccupant(o)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                {isActive && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        shiftingOccupantId === o.id
                                          ? resetShiftForm()
                                          : setShiftingOccupantId(o.id)
                                      }
                                    >
                                      Shift
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive"
                                      onClick={() => handleRemoveOccupant(o)}
                                      disabled={savingOccupant}
                                    >
                                      Remove
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                        {shiftingOccupantId === o.id && (
                          <tr>
                            <td colSpan={colCount} className="pb-3">
                              <div className="flex flex-wrap items-end gap-3 rounded-md border p-3">
                                <div className="min-w-[200px]">
                                  <div className="mb-1 text-xs font-semibold text-muted-foreground">
                                    Destination Unit
                                  </div>
                                  <Select
                                    value={shiftTargetUnitId}
                                    onValueChange={setShiftTargetUnitId}
                                  >
                                    <SelectTrigger className="h-9">
                                      <SelectValue placeholder="Select unit" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {otherUnits.map((h) => (
                                        <SelectItem key={h.id} value={String(h.id)}>
                                          {houseLabel(h)}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <div className="mb-1 text-xs font-semibold text-muted-foreground">
                                    Move Date
                                  </div>
                                  <Input
                                    type="date"
                                    value={shiftMoveDate}
                                    onChange={(e) => setShiftMoveDate(e.target.value)}
                                    className="h-9"
                                  />
                                </div>
                                <div className="flex-1 min-w-[160px]">
                                  <div className="mb-1 text-xs font-semibold text-muted-foreground">
                                    Remarks
                                  </div>
                                  <Input
                                    value={shiftRemarks}
                                    onChange={(e) => setShiftRemarks(e.target.value)}
                                    className="h-9"
                                  />
                                </div>
                                <div className="flex gap-2">
                                  <Button size="sm" variant="ghost" onClick={resetShiftForm}>
                                    Cancel
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => handleShiftOccupant(o)}
                                    disabled={savingOccupant}
                                  >
                                    {savingOccupant ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      "Confirm Shift"
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Dialog open={!!editingOccupant} onOpenChange={(o) => !o && setEditingOccupant(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Occupant</DialogTitle>
          </DialogHeader>
          {editingOccupant && (
            <div className="space-y-4">
              <div>
                <div className="mb-1 text-xs font-semibold text-muted-foreground">Occupant</div>
                <div className="text-sm font-medium">
                  {editingOccupant.employeeName ?? `User #${editingOccupant.userId}`}
                </div>
                <div className="text-xs text-muted-foreground">{editingOccupant.employeeEmail}</div>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-muted-foreground">
                  Point of Contact
                </div>
                <Select value={editPocUserId} onValueChange={setEditPocUserId}>
                  <SelectTrigger>
                    <SelectValue placeholder="No manager selected" />
                  </SelectTrigger>
                  <SelectContent>
                    {(managersByMarket.get(marketIdByUnitId.get(editingOccupant.unitId) ?? -1) ?? []).map(
                      (m) => (
                        <SelectItem key={m.id} value={String(m.id)}>
                          {m.fullName}
                          {m.title ? ` (${m.title})` : ""}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingOccupant(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveEditOccupant}
              disabled={togglingPocId === editingOccupant?.id}
            >
              {togglingPocId === editingOccupant?.id ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
