import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { reconAdminService, type ReconAccessTypes, type ReconUser } from "@/services/portals/recon";
import { cn } from "@/lib/utils";
import { Check, ChevronsUpDown, Loader2, LockKeyhole, RotateCcw, Save, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { PAGE_ITEMS, ReconAccess, ReconPage, SALES_RECON_PAGE_IDS } from "./useReconAccess";
import { FIELD_TYPE_IDS } from "./salesReconConfig";
import { SalesReconAccessDialog, VIEWS, accessKey } from "./components/SalesReconAccessDialog";
import { PageItemAccessDialog } from "./components/PageItemAccessDialog";
import { ReconLockDialog } from "./components/ReconLockDialog";

const SALES_ACTIONS: number[] = [ReconAccess.View, ReconAccess.Edit];

const PAGE_ACTIONS: Record<number, number[]> = {
  [ReconPage.Uploader]: [ReconAccess.View, ReconAccess.Upload],
  [ReconPage.VendorData]: [ReconAccess.View, ReconAccess.Edit, ReconAccess.Delete],
  [ReconPage.Mapping]: [ReconAccess.View, ReconAccess.Add, ReconAccess.Edit, ReconAccess.Delete, ReconAccess.Upload, ReconAccess.DeleteAll],
  [ReconPage.ManualEntries]: [ReconAccess.View, ReconAccess.Add, ReconAccess.Edit, ReconAccess.Delete, ReconAccess.Upload, ReconAccess.DeleteAll],
  [ReconPage.SummaryReport]: [ReconAccess.View],
  [ReconPage.Settings]: [ReconAccess.Edit],
};

export default function ReconAccessPage() {
  const [types, setTypes] = useState<ReconAccessTypes>({ pageTypes: [], accessTypes: [] });
  const [users, setUsers] = useState<ReconUser[]>([]);
  const [userId, setUserId] = useState<number | null>(null);
  const [userPicker, setUserPicker] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const [itemPage, setItemPage] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([reconAdminService.getReconAccessTypes(), reconAdminService.getReconUsers()])
      .then(([accessTypes, reconUsers]) => {
        setTypes(accessTypes);
        setUsers(reconUsers.filter((u) => !u.isAdmin));
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Failed to load users."));
  }, []);

  const user = users.find((u) => u.id === userId);

  useEffect(() => {
    if (userId == null) return;
    setLoading(true);
    reconAdminService.getReconUserAccessByUserId(userId)
      .then((data) => {
        const keys = new Set(data.access.map((x) => accessKey(x.pageTypeId, x.accessTypeId, x.fieldTypeId)));
        VIEWS.filter((v) => keys.delete(accessKey(v.page, ReconAccess.Edit)) && ![...keys].some((k) => k.startsWith(`${v.page}-${ReconAccess.Edit}-`))).forEach((v) => v.fields.forEach(([field]) => keys.add(accessKey(v.page, ReconAccess.Edit, FIELD_TYPE_IDS[field]))));
        setSaved(keys);
        setSelected(new Set(keys));
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Failed to load access."))
      .finally(() => setLoading(false));
  }, [userId]);

  const dirty = useMemo(() => saved.size !== selected.size || [...selected].some((k) => !saved.has(k)), [saved, selected]);

  const toggle = (pageTypeId: number, accessTypeId: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const prefix = accessTypeId === ReconAccess.View && !checked ? `${pageTypeId}-` : `${pageTypeId}-${accessTypeId}-`;
      [...next].filter((k) => k.startsWith(prefix)).forEach((k) => next.delete(k));
      if (checked) {
        next.add(accessKey(pageTypeId, accessTypeId));
        next.add(accessKey(pageTypeId, ReconAccess.View));
      }
      return next;
    });
  };

  const pageState = (pageTypeId: number, accessTypeId: number) => (!selected.has(accessKey(pageTypeId, accessTypeId)) ? false : [...selected].some((k) => k.startsWith(`${pageTypeId}-${accessTypeId}-`) && !k.endsWith("-")) ? "indeterminate" : true);

  const applySalesAccess = (keys: Set<string>) => setSelected((prev) => new Set([...[...prev].filter((k) => !SALES_RECON_PAGE_IDS.includes(Number(k.split("-")[0]))), ...keys]));

  const applyItemAccess = (pageTypeId: number, keys: Set<string>) => setSelected((prev) => new Set([...[...prev].filter((k) => !k.startsWith(`${pageTypeId}-`)), ...keys]));

  const salesKeys = (accessTypeId: number) => VIEWS.flatMap((v) => (accessTypeId === ReconAccess.Edit ? v.fields.map(([field]) => accessKey(v.page, accessTypeId, FIELD_TYPE_IDS[field])) : [accessKey(v.page, accessTypeId)]));

  const checkState = (keys: string[]) => (keys.every((k) => selected.has(k)) ? true : keys.some((k) => selected.has(k)) ? "indeterminate" : false);

  const toggleSales = (accessTypeIds: number[], checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!checked && accessTypeIds.includes(ReconAccess.View)) [...next].filter((k) => SALES_RECON_PAGE_IDS.includes(Number(k.split("-")[0]))).forEach((k) => next.delete(k));
      else accessTypeIds.flatMap(salesKeys).concat(checked ? salesKeys(ReconAccess.View) : []).forEach((k) => (checked ? next.add(k) : next.delete(k)));
      return next;
    });
  };

  const toggleRow = (pageTypeId: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      [...next].filter((k) => k.startsWith(`${pageTypeId}-`)).forEach((k) => next.delete(k));
      if (checked) PAGE_ACTIONS[pageTypeId].forEach((a) => next.add(accessKey(pageTypeId, a)));
      return next;
    });
  };

  const handleSave = async () => {
    if (userId == null) return;
    try {
      setSaving(true);
      const access = [...selected].map((k) => {
        const [pageTypeId, accessTypeId, fieldTypeId] = k.split("-");
        return { pageTypeId: Number(pageTypeId), accessTypeId: Number(accessTypeId), fieldTypeId: fieldTypeId ? Number(fieldTypeId) : null };
      });
      toast.success(await reconAdminService.saveUserAccess(userId, access));
      setSaved(new Set(selected));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save access.");
    } finally {
      setSaving(false);
    }
  };

  const [lockOpen, setLockOpen] = useState(false);
  const readOnly = !user || user.isAdmin || loading;

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold">Access Management</h1>
          <p className="text-sm text-muted-foreground">Choose which Recon pages and actions each user can use</p>
        </div>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setLockOpen(true)}><LockKeyhole className="h-4 w-4" />Lock</Button>
        <ReconLockDialog open={lockOpen} onClose={() => setLockOpen(false)} />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <Label>User</Label>
            <Popover open={userPicker} onOpenChange={setUserPicker}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="h-9 w-80 justify-between font-normal">
                  <span className="truncate">{user ? `${user.fullName} · ${user.email}` : "Select user"}</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="start">
                <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
                  <CommandInput placeholder="Search name or email..." />
                  <CommandList>
                    <CommandEmpty>No user found.</CommandEmpty>
                    <CommandGroup>
                      {users.map((u) => (
                        <CommandItem key={u.id} value={`${u.fullName} ${u.email}`} onSelect={() => { setUserId(u.id); setUserPicker(false); }}>
                          <Check className={cn("mr-2 h-4 w-4", u.id === userId ? "opacity-100" : "opacity-0")} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm">{u.fullName}</p>
                            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                          </div>
                          {u.isAdmin && <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Admin</span>}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-2">
            {dirty && !readOnly && <span className="text-xs text-amber-600">Unsaved changes</span>}
            <Button variant="outline" size="sm" onClick={() => setSelected(new Set(saved))} disabled={!dirty || readOnly || saving}>
              <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
            </Button>
            <Button size="sm" onClick={() => void handleSave()} disabled={!dirty || readOnly || saving}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save
            </Button>
          </div>
        </div>

        {user?.isAdmin && <p className="mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary">This user is a Recon admin and has full access to every page.</p>}
      </Card>

      <Card className="overflow-hidden p-0">
        {!user ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Select a user to manage access.</p>
        ) : loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Page</th>
                  {types.accessTypes.map((a) => <th key={a.id} className="px-4 py-2.5 text-center font-medium">{a.name}</th>)}
                  <th className="px-4 py-2.5 text-center font-medium">All</th>
                </tr>
              </thead>
              <tbody>
                {types.pageTypes.filter((p) => PAGE_ACTIONS[p.id] || p.id === ReconPage.SalesReconCashReconciled).map((p) => {
                  if (p.id === ReconPage.SalesReconCashReconciled) {
                    const salesAll = SALES_ACTIONS.flatMap(salesKeys);
                    return (
                      <tr key={p.id} className="border-t hover:bg-muted/30">
                        <td className="px-4 py-2.5 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            Sales Recon
                            <button type="button" title="Detailed access (Cash / Card, columns)" disabled={readOnly} onClick={() => setSalesOpen(true)} className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary disabled:pointer-events-none disabled:opacity-40">
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        </td>
                        {types.accessTypes.map((a) => (
                          <td key={a.id} className="px-4 py-2.5 text-center">
                            {SALES_ACTIONS.includes(a.id) ? (
                              <Checkbox className="mx-auto" checked={user.isAdmin || checkState(salesKeys(a.id))} disabled={readOnly} onCheckedChange={(checked) => toggleSales([a.id], checked === true)} />
                            ) : (
                              <span className="text-muted-foreground/40">–</span>
                            )}
                          </td>
                        ))}
                        <td className="px-4 py-2.5 text-center">
                          <Checkbox className="mx-auto" checked={user.isAdmin || checkState(salesAll)} disabled={readOnly} onCheckedChange={(checked) => toggleSales(SALES_ACTIONS, checked === true)} />
                        </td>
                      </tr>
                    );
                  }
                  const actions = PAGE_ACTIONS[p.id];
                  const rowStates = actions.map((a) => pageState(p.id, a));
                  const rowAll = rowStates.every((s) => s === true) ? true : rowStates.some(Boolean) ? "indeterminate" : false;
                  return (
                    <tr key={p.id} className="border-t hover:bg-muted/30">
                      <td className="px-4 py-2.5 font-medium">
                        {PAGE_ITEMS[p.id] ? (
                          <span className="inline-flex items-center gap-1.5">
                            {p.name}
                            <button type="button" title={PAGE_ITEMS[p.id].title} disabled={readOnly} onClick={() => setItemPage(p.id)} className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary disabled:pointer-events-none disabled:opacity-40">
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ) : p.name}
                      </td>
                      {types.accessTypes.map((a) => (
                        <td key={a.id} className="px-4 py-2.5 text-center">
                          {actions.includes(a.id) ? (
                            <Checkbox className="mx-auto" checked={user.isAdmin || pageState(p.id, a.id)} disabled={readOnly} onCheckedChange={(checked) => toggle(p.id, a.id, checked === true)} />
                          ) : (
                            <span className="text-muted-foreground/40">–</span>
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-center">
                        <Checkbox className="mx-auto" checked={user.isAdmin || rowAll} disabled={readOnly} onCheckedChange={(checked) => toggleRow(p.id, checked === true)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <SalesReconAccessDialog open={salesOpen} userName={user?.fullName ?? ""} value={selected} onApply={applySalesAccess} onClose={() => setSalesOpen(false)} />
      <PageItemAccessDialog pageTypeId={itemPage} userName={user?.fullName ?? ""} value={selected} onApply={applyItemAccess} onClose={() => setItemPage(null)} />
    </div>
  );
}
