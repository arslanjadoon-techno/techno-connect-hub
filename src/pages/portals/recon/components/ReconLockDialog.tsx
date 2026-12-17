import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { reconAdminService } from "@/services/portals/recon/recon-admin.service";
import type { ReconLock } from "@/services/portals/recon/types";
import { DEFAULT_LOCK_TAT_DAYS } from "../salesReconConfig";

const LOCK_FIELDS: [number, string, string][] = [
  [21, "Sales Report (RTPOS)", "Uploader"],
  [2, "Loomis", "Uploader"],
  [3, "TWG", "Uploader"],
  [4, "Brinks", "Uploader"],
  [5, "Superior / Tidel", "Uploader"],
  [16, "CardPoint", "Uploader"],
  [17, "Pioneer", "Uploader"],
  [18, "Clover", "Uploader"],
  [1, "Batch Closing", "Uploader"],
  [22, "Bank", "Uploader"],
  [24, "Other Sales", "Sales Recon"],
  [6, "Envelope", "Sales Recon"],
  [7, "Chargeback", "Sales Recon"],
  [8, "Expense", "Sales Recon"],
  [9, "Short", "Sales Recon"],
  [10, "Over", "Sales Recon"],
  [27, "Acc Coverage", "Sales Recon"],
  [15, "Cash in Hand", "Sales Recon"],
  [11, "Other Adjustment", "Sales Recon"],
];

type Draft = { tatDays: string; allowFrom: string; allowTo: string; isActive: boolean };

const toDraft = (lock?: ReconLock): Draft => ({ tatDays: String(lock?.tatDays ?? DEFAULT_LOCK_TAT_DAYS), allowFrom: lock?.allowFrom?.slice(0, 10) ?? "", allowTo: lock?.allowTo?.slice(0, 10) ?? "", isActive: lock?.isActive ?? false });

export function ReconLockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const locks = await reconAdminService.getReconLocks();
      setDrafts(Object.fromEntries(LOCK_FIELDS.map(([id]) => [id, toDraft(locks.find((l) => l.fieldTypeId === id))])));
    } catch {
      toast.error("Failed to load lock settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (open) void load(); }, [open]);

  const update = (id: number, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const save = async (id: number, name: string) => {
    const d = drafts[id];
    const tatDays = Number(d.tatDays);
    if (!Number.isInteger(tatDays) || tatDays < 0 || tatDays > 365) return toast.error("TAT must be 0 to 365 days.");
    if (!!d.allowFrom !== !!d.allowTo) return toast.error("Set both Allow From and Allow To, or leave both empty.");
    if (d.allowFrom && d.allowFrom > d.allowTo) return toast.error("Allow From must be before Allow To.");
    setSaving(id);
    try {
      await reconAdminService.saveReconLock({ fieldTypeId: id, tatDays, allowFrom: d.allowFrom || undefined, allowTo: d.allowTo || undefined, isActive: d.isActive });
      toast.success(`${name} lock saved.`);
    } catch {
      toast.error(`Failed to save ${name} lock.`);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Lock</DialogTitle>
          <DialogDescription>Lock is off by default. Turn it on to lock data older than TAT days for upload and edit. Allow From / To opens a locked date range.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto rounded-md border">
        {loading ? (
          <div className="flex items-center justify-center p-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2">Column / File</th>
                <th className="px-3 py-2">Used In</th>
                <th className="px-3 py-2">Lock</th>
                <th className="px-3 py-2">TAT (days)</th>
                <th className="px-3 py-2">Allow From</th>
                <th className="px-3 py-2">Allow To</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {LOCK_FIELDS.map(([id, name, usedIn]) => {
                const d = drafts[id];
                if (!d) return null;
                return (
                  <tr key={id} className="border-t">
                    <td className="px-3 py-2 font-medium">{name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{usedIn}</td>
                    <td className="px-3 py-2"><Switch checked={d.isActive} onCheckedChange={(v) => update(id, { isActive: v })} /></td>
                    <td className="px-3 py-2"><Input type="number" min={0} max={365} className="h-8 w-24" value={d.tatDays} disabled={!d.isActive} onChange={(e) => update(id, { tatDays: e.target.value })} /></td>
                    <td className="px-3 py-2"><Input type="date" className="h-8 w-40" value={d.allowFrom} disabled={!d.isActive} onChange={(e) => update(id, { allowFrom: e.target.value })} /></td>
                    <td className="px-3 py-2"><Input type="date" className="h-8 w-40" value={d.allowTo} disabled={!d.isActive} onChange={(e) => update(id, { allowTo: e.target.value })} /></td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" disabled={saving === id} onClick={() => save(id, name)}>
                        {saving === id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Save
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
