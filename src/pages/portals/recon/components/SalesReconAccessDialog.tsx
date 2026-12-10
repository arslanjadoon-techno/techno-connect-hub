import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { BadgeCheck, Banknote, CreditCard, Eye, Lock, Pencil, Scale } from "lucide-react";
import { ReconAccess, SALES_RECON_PAGES, SALES_RECON_PAGE_IDS } from "../useReconAccess";
import { FIELD_TYPE_IDS, salesReconFields, type Mode, type SalesReconView } from "../salesReconConfig";

export const accessKey = (pageTypeId: number, accessTypeId: number, fieldTypeId?: number | null) => `${pageTypeId}-${accessTypeId}-${fieldTypeId ?? ""}`;

export const VIEWS = (["Cash", "Card"] as Mode[]).flatMap((mode) => (["Reconciled", "Verified"] as SalesReconView[]).map((view) => ({ mode, view, page: SALES_RECON_PAGES[mode][view] as number, fields: salesReconFields(mode, view) })));
const FIELDS = VIEWS.flatMap((v) => v.fields).filter(([key], i, all) => all.findIndex(([k]) => k === key) === i);
const ACCESS_ROWS: [string, number, string][] = [["Can open", ReconAccess.View, "See this view and its numbers"]];

export function salesReconSummary(keys: Set<string>, page: number) {
  if (!keys.has(accessKey(page, ReconAccess.View))) return { label: "No access", tone: "off" as const };
  const edits = [...keys].filter((k) => k.startsWith(`${page}-${ReconAccess.Edit}-`)).length;
  return edits ? { label: `Edit ${edits}`, tone: "edit" as const } : { label: "View only", tone: "view" as const };
}

export const toneClass = { off: "bg-muted text-muted-foreground", view: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300", edit: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" };

interface Props {
  open: boolean;
  userName: string;
  value: Set<string>;
  onApply: (keys: Set<string>) => void;
  onClose: () => void;
}

export function SalesReconAccessDialog({ open, userName, value, onApply, onClose }: Props) {
  const [keys, setKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) setKeys(new Set([...value].filter((k) => SALES_RECON_PAGE_IDS.includes(Number(k.split("-")[0])))));
  }, [open, value]);

  const toggle = (page: number, accessTypeId: number, checked: boolean, field?: string) => {
    setKeys((prev) => {
      const next = new Set(prev);
      if (accessTypeId === ReconAccess.View && !checked) [...next].filter((k) => k.startsWith(`${page}-`)).forEach((k) => next.delete(k));
      else if (checked) {
        next.add(accessKey(page, accessTypeId, field ? FIELD_TYPE_IDS[field] : null));
        next.add(accessKey(page, ReconAccess.View));
      } else next.delete(accessKey(page, accessTypeId, field ? FIELD_TYPE_IDS[field] : null));
      return next;
    });
  };

  const toggleAllFields = (v: (typeof VIEWS)[number], checked: boolean) => v.fields.forEach(([field]) => toggle(v.page, ReconAccess.Edit, checked, field));

  const preset = (editViews: SalesReconView[] | null) => {
    const next = new Set<string>();
    if (editViews) {
      VIEWS.forEach((v) => {
        next.add(accessKey(v.page, ReconAccess.View));
        if (!editViews.includes(v.view)) return;
        v.fields.forEach(([field]) => next.add(accessKey(v.page, ReconAccess.Edit, FIELD_TYPE_IDS[field])));
      });
    }
    setKeys(next);
  };

  const cell = "px-3 py-2 text-center";

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Sales Recon Access</DialogTitle>
          <DialogDescription>Choose what {userName} can do in each Sales Recon view.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Quick setup</span>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset(["Reconciled", "Verified"])}><Pencil className="mr-1 h-3 w-3" /> Full access</Button>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset(["Reconciled"])}><Scale className="mr-1 h-3 w-3" /> Edit Reconciled only</Button>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset([])}><Eye className="mr-1 h-3 w-3" /> View only</Button>
          <Button variant="outline" size="sm" className="h-7 rounded-full" onClick={() => preset(null)}><Lock className="mr-1 h-3 w-3" /> No access</Button>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/60">
                <th rowSpan={2} className="w-52 px-4 py-2 text-left font-medium">Permission</th>
                <th colSpan={2} className="border-l px-3 py-2"><span className="inline-flex items-center gap-1.5 font-semibold"><Banknote className="h-4 w-4 text-emerald-600" /> Cash</span></th>
                <th colSpan={2} className="border-l px-3 py-2"><span className="inline-flex items-center gap-1.5 font-semibold"><CreditCard className="h-4 w-4 text-sky-600" /> Card</span></th>
              </tr>
              <tr className="bg-muted/30 text-xs">
                {VIEWS.map((v) => {
                  const summary = salesReconSummary(keys, v.page);
                  return (
                    <th key={v.page} className={cn("px-3 py-2 font-medium", v.view === "Reconciled" && "border-l")}>
                      <div className="flex flex-col items-center gap-1">
                        <span className="inline-flex items-center gap-1">{v.view === "Reconciled" ? <Scale className="h-3.5 w-3.5" /> : <BadgeCheck className="h-3.5 w-3.5" />} {v.view}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", toneClass[summary.tone])}>{summary.label}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ACCESS_ROWS.map(([label, accessTypeId, hint]) => (
                <tr key={label} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-2"><p className="font-medium">{label}</p><p className="text-xs text-muted-foreground">{hint}</p></td>
                  {VIEWS.map((v) => (
                    <td key={v.page} className={cn(cell, v.view === "Reconciled" && "border-l")}>
                      <Checkbox className="mx-auto" checked={keys.has(accessKey(v.page, accessTypeId))} onCheckedChange={(checked) => toggle(v.page, accessTypeId, checked === true)} />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t bg-muted/40">
                <td className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Edit columns</td>
                {VIEWS.map((v) => {
                  const all = v.fields.every(([field]) => keys.has(accessKey(v.page, ReconAccess.Edit, FIELD_TYPE_IDS[field])));
                  return (
                    <td key={v.page} className={cn(cell, v.view === "Reconciled" && "border-l")}>
                      <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => toggleAllFields(v, !all)}>{all ? "Clear all" : "Select all"}</button>
                    </td>
                  );
                })}
              </tr>
              {FIELDS.map(([field, label]) => (
                <tr key={field} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-2">{label}</td>
                  {VIEWS.map((v) => (
                    <td key={v.page} className={cn(cell, v.view === "Reconciled" && "border-l")}>
                      {v.fields.some(([f]) => f === field) ? (
                        <Checkbox className="mx-auto" checked={keys.has(accessKey(v.page, ReconAccess.Edit, FIELD_TYPE_IDS[field]))} onCheckedChange={(checked) => toggle(v.page, ReconAccess.Edit, checked === true, field)} />
                      ) : (
                        <span className="text-muted-foreground/40">–</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { onApply(keys); onClose(); }}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
