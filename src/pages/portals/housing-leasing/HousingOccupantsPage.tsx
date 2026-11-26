import { Fragment, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  housingLeasingService,
  type HousingLeaseRecord,
  type HousingOccupant,
} from "@/services/portals/housing-leasing";
import { usersService } from "@/services/user-manager/users.service";
import type { BackendUser } from "@/lib/api/client";
import { useCanShow, useCanWrite } from "@/lib/housing-leasing-permissions";

/**
 * Standalone Occupants page (sidebar item, not reached by drilling into a
 * lease) - pick a house from the dropdown, then manage/view its full
 * occupant history (current + past, with move-in/move-out date ranges).
 * Add/Shift/Remove all act immediately. A lease detail page can deep-link
 * here with ?unitId= to pre-select a house.
 */
export default function HousingOccupantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const unitIdParam = searchParams.get("unitId");
  const unitId = unitIdParam ? Number(unitIdParam) : NaN;

  const canShowOccupants = useCanShow("housingleasing.edit_occupants");
  const canWriteOccupants = useCanWrite("housingleasing.edit_occupants");

  const [allLeases, setAllLeases] = useState<HousingLeaseRecord[]>([]);
  const [loadingLeases, setLoadingLeases] = useState(true);
  const [occupants, setOccupants] = useState<HousingOccupant[]>([]);
  const [loadingOccupants, setLoadingOccupants] = useState(false);
  const [addingOccupant, setAddingOccupant] = useState(false);
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [employeeResults, setEmployeeResults] = useState<BackendUser[]>([]);
  const [searchingEmployees, setSearchingEmployees] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<BackendUser | null>(null);
  const [newOccupantMoveIn, setNewOccupantMoveIn] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [newOccupantRemarks, setNewOccupantRemarks] = useState("");
  const [newOccupantIsPoc, setNewOccupantIsPoc] = useState(false);
  const [savingOccupant, setSavingOccupant] = useState(false);
  const [togglingPocId, setTogglingPocId] = useState<number | null>(null);
  const [shiftingOccupantId, setShiftingOccupantId] = useState<number | null>(null);
  const [shiftTargetUnitId, setShiftTargetUnitId] = useState("");
  const [shiftMoveDate, setShiftMoveDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftRemarks, setShiftRemarks] = useState("");

  const currentUnit = allLeases.find((l) => l.unitId === unitId);

  useEffect(() => {
    setLoadingLeases(true);
    housingLeasingService
      .getAllHousingLeasing()
      .then(setAllLeases)
      .catch((error) => console.error("Error loading units:", error))
      .finally(() => setLoadingLeases(false));
  }, []);

  const loadOccupants = useCallback(async () => {
    if (!Number.isFinite(unitId)) {
      setOccupants([]);
      return;
    }
    setLoadingOccupants(true);
    try {
      const data = await housingLeasingService.getHousingOccupants(unitId);
      setOccupants(data);
    } catch (error) {
      console.error("Error loading occupants:", error);
    } finally {
      setLoadingOccupants(false);
    }
  }, [unitId]);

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
    setEmployeeQuery("");
    setEmployeeResults([]);
    setSelectedEmployee(null);
    setNewOccupantMoveIn(new Date().toISOString().slice(0, 10));
    setNewOccupantRemarks("");
    setNewOccupantIsPoc(false);
  };

  const handleAddOccupant = async () => {
    if (!selectedEmployee || !Number.isFinite(unitId)) {
      toast.error("Pick an employee first.");
      return;
    }
    setSavingOccupant(true);
    try {
      await housingLeasingService.addHousingOccupant({
        unitId,
        userId: selectedEmployee.id,
        moveInDate: newOccupantMoveIn,
        remarks: newOccupantRemarks || null,
        isPointOfContact: newOccupantIsPoc,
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

  const handleTogglePoc = async (occupant: HousingOccupant) => {
    setTogglingPocId(occupant.id);
    try {
      await housingLeasingService.setHousingOccupantPointOfContact({
        occupantId: occupant.id,
        isPointOfContact: !occupant.isPointOfContact,
      });
      setOccupants((prev) =>
        prev.map((o) => (o.id === occupant.id ? { ...o, isPointOfContact: !o.isPointOfContact } : o)),
      );
    } catch (error) {
      toast.error((error as Error).message || "Failed to update Point of Contact.");
    } finally {
      setTogglingPocId(null);
    }
  };

  if (!canShowOccupants) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <p>You don't have access to this page.</p>
      </div>
    );
  }

  const otherUnits = allLeases.filter((l) => l.unitId != null && l.unitId !== unitId);

  return (
    <div className="w-full max-w-5xl space-y-4 animate-fade-in pb-8">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold">Occupants</h1>
          <p className="text-sm text-muted-foreground">
            Select a house to view and manage who lives there, current and past
          </p>
        </div>
      </div>

      <Card className="p-4">
        <div className="max-w-sm">
          <div className="mb-1 text-xs font-semibold text-muted-foreground">House</div>
          <Select
            value={Number.isFinite(unitId) ? String(unitId) : ""}
            onValueChange={(v) => setSearchParams(v ? { unitId: v } : {})}
            disabled={loadingLeases}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder={loadingLeases ? "Loading houses..." : "Select a house"} />
            </SelectTrigger>
            <SelectContent>
              {allLeases
                .filter((l) => l.unitId != null)
                .map((l) => (
                  <SelectItem key={l.unitId} value={String(l.unitId)}>
                    {l.unitName ?? `Unit ${l.unitId}`}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {!Number.isFinite(unitId) ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Select a house above to view its occupants.
        </Card>
      ) : (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">
              {currentUnit?.unitName ?? `Unit ${unitId}`} &mdash; Occupant History
            </h2>
            {canWriteOccupants && !addingOccupant && (
              <Button size="sm" variant="outline" onClick={() => setAddingOccupant(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add Occupant
              </Button>
            )}
          </div>

          {addingOccupant && (
            <div className="mb-4 space-y-3 rounded-md border p-3">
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
                  value={newOccupantIsPoc ? "Yes" : "No"}
                  onValueChange={(v) => setNewOccupantIsPoc(v === "Yes")}
                >
                  <SelectTrigger className="h-9 w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Yes">Yes</SelectItem>
                    <SelectItem value="No">No</SelectItem>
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
          ) : occupants.length === 0 ? (
            <p className="text-sm text-muted-foreground">No occupants recorded for this unit.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Emp ID</th>
                    <th className="px-3 py-2">Phone Number</th>
                    <th className="px-3 py-2">POC</th>
                    <th className="px-3 py-2">Move In</th>
                    <th className="px-3 py-2">Move Out</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Remarks</th>
                    {canWriteOccupants && <th className="px-3 py-2 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {occupants.map((o) => {
                    const isActive = o.moveOutDate == null;
                    return (
                      <Fragment key={o.id}>
                        <tr className="border-b last:border-0">
                          <td className="px-3 py-2">
                            <div>{o.employeeName ?? `User #${o.userId}`}</div>
                            <div className="text-xs text-muted-foreground">{o.employeeEmail}</div>
                          </td>
                          <td className="px-3 py-2">{o.userId}</td>
                          <td className="px-3 py-2">{o.employeePhone ?? "—"}</td>
                          <td className="px-3 py-2">
                            {canWriteOccupants ? (
                              <Select
                                value={o.isPointOfContact ? "Yes" : "No"}
                                onValueChange={() => handleTogglePoc(o)}
                                disabled={togglingPocId === o.id}
                              >
                                <SelectTrigger className="h-8 w-20">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Yes">Yes</SelectItem>
                                  <SelectItem value="No">No</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm">{o.isPointOfContact ? "Yes" : "No"}</span>
                            )}
                          </td>
                          <td className="px-3 py-2">{o.moveInDate?.slice(0, 10)}</td>
                          <td className="px-3 py-2">{o.moveOutDate?.slice(0, 10) ?? "—"}</td>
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
                              {isActive && (
                                <div className="flex justify-end gap-2">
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
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                        {shiftingOccupantId === o.id && (
                          <tr>
                            <td colSpan={canWriteOccupants ? 9 : 8} className="pb-3">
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
                                      {otherUnits.map((l) => (
                                        <SelectItem key={l.unitId} value={String(l.unitId)}>
                                          {l.unitName ?? `Unit ${l.unitId}`}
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
    </div>
  );
}
