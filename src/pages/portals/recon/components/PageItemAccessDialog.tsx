import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Eye, Lock, ShieldCheck } from "lucide-react";
import { PAGE_ITEMS, ReconAccess } from "../useReconAccess";
import { accessKey } from "./SalesReconAccessDialog";

const ACCESS_NAMES: Record<number, string> = { [ReconAccess.View]: "View", [ReconAccess.Add]: "Add", [ReconAccess.Edit]: "Edit", [ReconAccess.Delete]: "Delete", [ReconAccess.Upload]: "Upload" };

interface Props {
  pageTypeId: number | null;
  userName: string;
  value: Set<string>;
  onApply: (pageTypeId: number, keys: Set<string>) => void;
  onClose: () => void;
}

export function PageItemAccessDialog({ pageTypeId, userName, value, onApply, onClose }: Props) {
  const config = pageTypeId != null ? PAGE_ITEMS[pageTypeId] : undefined;
  const allIds = config?.items.map(([, , id]) => id) ?? [];
  const [checked, setChecked] = useState<Record<number, Set<number>>>({});

  useEffect(() => {
    if (pageTypeId == null || !config) return;
    setChecked(Object.fromEntries(config.actions.map((a) => {
      if (!value.has(accessKey(pageTypeId, a))) return [a, new Set<number>()];
      const ids = [...value].filter((k) => k.startsWith(`${pageTypeId}-${a}-`) && !k.endsWith("-")).map((k) => Number(k.split("-")[2]));
      return [a, new Set(ids.length ? ids : allIds)];
    })));
  }, [pageTypeId, value]);

  const update = (fn: (next: Record<number, Set<number>>) => void) => setChecked((prev) => {
    const next = Object.fromEntries(Object.entries(prev).map(([a, s]) => [a, new Set(s)])) as Record<number, Set<number>>;
    fn(next);
    return next;
  });

  const toggle = (accessTypeId: number, ids: number[], on: boolean) => update((next) => {
    ids.forEach((id) => {
      if (on) {
        next[accessTypeId].add(id);
        next[ReconAccess.View].add(id);
      } else if (accessTypeId === ReconAccess.View) Object.values(next).forEach((s) => s.delete(id));
      else next[accessTypeId].delete(id);
    });
  });

  const preset = (actions: number[]) => update((next) => Object.keys(next).forEach((a) => (next[Number(a)] = new Set(actions.includes(Number(a)) ? allIds : []))));

  const state = (accessTypeId: number) => {
    const size = checked[accessTypeId]?.size ?? 0;
    return size === allIds.length ? true : size ? "indeterminate" : false;
  };

  const apply = () => {
    if (pageTypeId == null || !config) return;
    const keys = new Set<string>();
    config.actions.forEach((a) => {
      const ids = checked[a] ?? new Set<number>();
      if (!ids.size) return;
      keys.add(accessKey(pageTypeId, a));
      if (ids.size < allIds.length) ids.forEach((id) => keys.add(accessKey(pageTypeId, a, id)));
    });
    onApply(pageTypeId, keys);
    onClose();
  };

  return (
    <Dialog open={!!config} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{config?.title}</DialogTitle>
          <DialogDescription>Everything is on by default. Turn off what {userName} should not use.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Quick setup</span>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset(config?.actions ?? [])}><ShieldCheck className="mr-1 h-3 w-3" /> Full access</Button>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset([ReconAccess.View])}><Eye className="mr-1 h-3 w-3" /> View only</Button>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset([])}><Lock className="mr-1 h-3 w-3" /> No access</Button>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">{config?.label}</th>
                {config?.actions.map((a) => (
                  <th key={a} className="px-3 py-2.5 text-center font-medium">
                    <div className="flex flex-col items-center gap-1.5">
                      {ACCESS_NAMES[a]}
                      <Checkbox checked={state(a)} onCheckedChange={(on) => toggle(a, allIds, on === true)} />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {config?.items.map(([key, label, id]) => (
                <tr key={key} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-2.5 font-medium">{label}</td>
                  {config.actions.map((a) => (
                    <td key={a} className="px-3 py-2.5 text-center">
                      <Checkbox className="mx-auto" checked={checked[a]?.has(id) ?? false} onCheckedChange={(on) => toggle(a, [id], on === true)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={apply}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
