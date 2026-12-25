import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ArrowLeftRight, Check, ChevronsUpDown, Copy, ExternalLink, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { usersService } from "@/services/user-manager/users.service";
import type { BackendUser } from "@/lib/api/client";
import { FIELD_TYPE_IDS, OTHER } from "../salesReconConfig";

export interface SplitLine {
  amount: string;
  storeCode: string;
  date: string;
  typeId: string;
  ntid: string;
  mode: string;
  field: string;
}

type AdjustmentType = { id: number; name: string; fieldTypeId?: number | null };
const EMPLOYEE_TYPE = "Employee (NTID)";

export type EntryRow = { id?: number; amount: string; remarks: string };

export interface Split {
  base: number;
  lines: SplitLine[];
  remarks: string;
}

export interface SplitCell {
  field: string;
  label: string;
  uploaded: number;
  adjustment: number;
  manual: boolean;
  free?: boolean;
}

export interface IncomingLine {
  label: string;
  from: string;
  amount: number;
  type: string;
  goKey: string;
  goMode: string;
  remove?: () => Promise<void>;
}

interface PreviewState {
  difference: number;
  status: string;
}

const statusColor = (status: string) => (status === "Reconciled" || status === "Verified" ? "text-emerald-600 dark:text-emerald-400" : status === "Pending" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground");

interface Props {
  open: boolean;
  storeCode: string;
  salesDate: string;
  initialField: string;
  summary: [string, string][];
  cells: SplitCell[];
  splits: Record<string, Split>;
  incoming: IncomingLine[];
  types: AdjustmentType[];
  rowKeys: Set<string>;
  storesOn: (date: string) => Promise<[string, string][]>;
  mode: string;
  sendFields: [string, string][];
  onSave: (field: string, split: Split | null) => Promise<boolean>;
  preview: (field: string, lines: SplitLine[]) => { label: string; before: PreviewState; after: PreviewState }[];
  previewLoading?: boolean;
  onAddType: (name: string, fieldTypeId: number) => Promise<AdjustmentType>;
  onUpdateType: (id: number, name: string) => Promise<void>;
  onDeleteType: (id: number) => Promise<void>;
  onClose: () => void;
  access: { canEdit: (field: string) => boolean };
  extra?: ReactNode;
  onGoTo?: (key: string, mode: string) => void;
  entryFields?: string[];
  loadEntries?: (field: string) => Promise<EntryRow[]>;
  onSaveEntries?: (field: string, original: EntryRow[], rows: EntryRow[]) => Promise<boolean>;
}

const num = (value: unknown) => Number(value) || 0;
const round2 = (value: number) => Math.round(value * 100) / 100;

function money(value: number): string {
  if (!value) return "-";
  const formatted = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `(${formatted})` : formatted;
}

export function ReconSplitSheet({ open, storeCode, salesDate, initialField, summary, cells, splits, incoming, types, rowKeys, storesOn, mode, sendFields, onSave, preview, previewLoading, onAddType, onUpdateType, onDeleteType, onClose, access, extra, onGoTo, entryFields, loadEntries, onSaveEntries }: Props) {
  const canOpen = (f: string) => access.canEdit(f);
  const [field, setField] = useState("");
  const [lines, setLines] = useState<SplitLine[] | null>(null);
  const [remarks, setRemarks] = useState("");
  const [newType, setNewType] = useState("");
  const [addingType, setAddingType] = useState<number | null>(null);
  const [managingTypes, setManagingTypes] = useState(false);
  const [typeNames, setTypeNames] = useState<Record<number, string>>({});
  const [confirmTypeId, setConfirmTypeId] = useState<number | null>(null);
  const [typeBusy, setTypeBusy] = useState<number | null>(null);
  const [addingBusy, setAddingBusy] = useState(false);
  const [storePicker, setStorePicker] = useState<number | null>(null);
  const [sendRow, setSendRow] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const [entry, setEntry] = useState<{ original: EntryRow[]; rows: EntryRow[] } | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [employeePicker, setEmployeePicker] = useState<number | null>(null);
  const [employees, setEmployees] = useState<BackendUser[] | null>(null);
  const [dateStores, setDateStores] = useState<Record<string, [string, string][]>>({});

  const cell = cells.find((c) => c.field === field);
  const typeName = (id: string) => types.find((t) => String(t.id) === id)?.name ?? "";
  const needsEmployee = (id: string) => typeName(id) === EMPLOYEE_TYPE;
  const employeeTypeId = String(types.find((t) => t.name === EMPLOYEE_TYPE)?.id ?? "");
  const ntidOnly = field === "chargeback" && !!employeeTypeId;
  const lineType = (l: SplitLine) => (ntidOnly ? employeeTypeId : l.typeId);
  const typeLabel = field === "expense" ? "Category" : "Type";
  const fieldTypes = types.filter((t) => t.fieldTypeId === FIELD_TYPE_IDS[field]);
  const showTypes = field === "expense" || field === OTHER;
  const otherMode = mode === "Cash" ? "Card" : "Cash";
  const canSend = sendFields.some(([f]) => f === field);
  const sendLabel = (f: string) => sendFields.find(([key]) => key === f)?.[1] ?? f;

  const goLink = (key: string, target: string) => (onGoTo ? <button type="button" className="ml-2 inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline" onClick={() => onGoTo(key, target)}>Go to record <ExternalLink className="h-3 w-3" /></button> : null);
  const employeeName = (ntid: string) => employees?.find((u) => u.email === ntid)?.fullName ?? "";

  useEffect(() => {
    if (employeePicker === null || employees) return;
    usersService.getAll().then((res) => setEmployees(res.data ?? [])).catch(() => { setEmployees([]); toast.error("Failed to load employees."); });
  }, [employeePicker, employees]);

  useEffect(() => {
    [...new Set((lines ?? []).map((l) => l.date))].filter((d) => d && !dateStores[d]).forEach((d) => storesOn(d).then((list) => setDateStores((prev) => ({ ...prev, [d]: list }))).catch(() => setDateStores((prev) => ({ ...prev, [d]: [] }))));
  }, [lines]);

  const hasData = (l: SplitLine) => rowKeys.has(`${l.storeCode}|${l.date}`) || !!dateStores[l.date]?.some(([store]) => store === l.storeCode);

  const startEdit = (nextField: string) => {
    const target = cells.find((c) => c.field === nextField);
    if (!target) return;
    if (entryFields?.includes(nextField) && !splits[nextField] && loadEntries) {
      setField(nextField);
      setEntry({ original: [], rows: [] });
      setEntryLoading(true);
      loadEntries(nextField).then((list) => setEntry({ original: list, rows: list.length ? list.map((r) => ({ ...r })) : [{ amount: "", remarks: "" }] })).catch(() => { setEntry(null); toast.error("Failed to load entries."); }).finally(() => setEntryLoading(false));
      return;
    }
    const split = splits[nextField];
    setField(nextField);
    setSendRow(null);
    setLines(split ? split.lines.map((l) => ({ ...l })) : [{ amount: target.uploaded && nextField !== OTHER ? String(target.uploaded) : "", storeCode, date: salesDate, typeId: "", ntid: "", mode: "", field: "" }]);
    setRemarks(split?.remarks ?? "");
  };

  useEffect(() => {
    setLines(null);
    setNewType("");
    setField(initialField || cells[0]?.field || "");
  }, [open, storeCode, salesDate, initialField]);

  const removeIncoming = async (i: number) => {
    setRemoving(i);
    await incoming[i].remove?.();
    setRemoving(null);
  };

  const setEntryRow = (i: number, patch: Partial<EntryRow>) => setEntry((prev) => (prev ? { ...prev, rows: prev.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) } : prev));

  const saveEntry = async (rows?: EntryRow[]) => {
    if (!entry || !onSaveEntries) return;
    setSaving(true);
    const ok = await onSaveEntries(field, entry.original, rows ?? entry.rows);
    setSaving(false);
    if (ok) setEntry(null);
  };

  const linesTotal = round2((lines ?? []).reduce((s, l) => s + num(l.amount), 0));
  const balanced = !cell || cell.manual || cell.free ||linesTotal === round2(cell.uploaded);
  const missingTarget = (lines ?? []).some((l) => !hasData(l));
  const missingEmployee = (lines ?? []).some((l) => (ntidOnly || num(l.amount)) && needsEmployee(lineType(l)) && !l.ntid);
  const changes = lines ? preview(field, lines.filter((l) => num(l.amount) || l.mode)) : [];
  const updateLine =(index: number, patch: Partial<SplitLine>) => setLines((prev) => prev?.map((l, i) => (i === index ? { ...l, ...patch } : l)) ?? null);

  const persist = async (split: Split | null) => {
    if (!cell) return;
    setSaving(true);
    const saved = await onSave(cell.field, split);
    setSaving(false);
    if (saved) setLines(null);
  };

  const save = () => {
    if (!cell || !lines) return;
    const clean = lines.filter((l) => num(l.amount)).map((l) => ({ ...l, typeId: lineType(l) }));
    const untouched = !cell.manual && clean.length === 1 && num(clean[0].amount) === round2(cell.uploaded) &&clean[0].storeCode === storeCode && clean[0].date === salesDate && !clean[0].mode && !clean[0].typeId && !remarks.trim();
    void persist(untouched ? null : { base: cell.uploaded, lines: clean, remarks: remarks.trim() });
  };

  const openManageTypes = () => { setTypeNames(Object.fromEntries(fieldTypes.map((t) => [t.id, t.name]))); setConfirmTypeId(null); setManagingTypes(true); };
  const renameType = async (id: number) => {
    const name = (typeNames[id] ?? "").trim();
    if (!name) return;
    setTypeBusy(id);
    try { await onUpdateType(id, name); toast.success("Type updated."); } catch (error) { toast.error(error instanceof Error ? error.message : "Failed to update type."); } finally { setTypeBusy(null); }
  };
  const removeType = async (id: number) => {
    setTypeBusy(id);
    try { await onDeleteType(id); setLines((prev) => prev?.map((l) => (l.typeId === String(id) ? { ...l, typeId: "" } : l)) ?? null); setConfirmTypeId(null); toast.success("Type deleted."); } catch (error) { toast.error(error instanceof Error ? error.message : "Failed to delete type."); } finally { setTypeBusy(null); }
  };

  const addType = async (index: number) => {
    if (!newType.trim() || addingBusy) return;
    setAddingBusy(true);
    try {
      const added = await onAddType(newType.trim(), FIELD_TYPE_IDS[field]);
      updateLine(index, { typeId: String(added.id) });
      setNewType("");
      setAddingType(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add type.");
    } finally {
      setAddingBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(value) => !value && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{storeCode} · {salesDate}</SheetTitle>
        </SheetHeader>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {summary.map(([label, value]) => (
            <div key={label} className="rounded-md border px-3 py-2">
              <p className="text-[11px] text-muted-foreground">{label}</p>
              <p className="text-sm font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>

            <table className="mt-4 w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-xs">
                  <th className="border px-2 py-1.5 text-left">Column</th>
                  <th className="border px-2 py-1.5 text-right">Uploaded</th>
                  <th className="border px-2 py-1.5 text-right">Adjustment</th>
                  <th className="border px-2 py-1.5 text-right">Net</th>
                  <th className="border px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {cells.map((c) => (
                  <tr key={c.field} onClick={() => setField(c.field)} className={cn("cursor-pointer hover:bg-muted/50", c.field === field && "bg-primary/10 font-medium")}>
                    <td className="border px-2 py-1.5">{c.label}</td>
                    <td className="border px-2 py-1.5 text-right tabular-nums">{money(c.uploaded)}</td>
                    <td className={cn("border px-2 py-1.5 text-right tabular-nums", c.adjustment && "font-medium text-amber-600 dark:text-amber-400")}>{money(c.adjustment)}</td>
                    <td className="border px-2 py-1.5 text-right font-semibold tabular-nums">{money(round2(c.uploaded + c.adjustment))}</td>
                    <td className="border px-1 text-center">
                      {canOpen(c.field) && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEdit(c.field)} title="Edit"><Pencil className="h-3.5 w-3.5" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 space-y-2">
              <p className="text-sm font-semibold">Adjustment history</p>
              {Object.keys(splits).length === 0 && incoming.length === 0 && <p className="text-sm text-muted-foreground">No adjustments.</p>}
              {cells.filter((c) => splits[c.field]).map((c) => (
                <div key={c.field} className="rounded-md border p-2 text-sm">
                  <p className="font-medium">{c.label}: {money(splits[c.field].base)} split</p>
                  {splits[c.field].lines.map((l, i) => (
                    <p key={i} className="text-muted-foreground">{money(num(l.amount))} → {l.mode ? `${l.mode} · ${l.storeCode} · ${l.date} · ${sendLabel(l.field)}` : l.storeCode === storeCode && l.date === salesDate ? "kept here" : `${l.storeCode} · ${l.date}`}{l.typeId && ` · ${typeName(l.typeId)}`}{l.ntid && ` · ${l.ntid}`}{(l.mode || l.storeCode !== storeCode || l.date !== salesDate) && goLink(`${l.storeCode}|${l.date}`, l.mode || mode)}</p>
                  ))}
                  {splits[c.field].remarks && <p className="mt-1 text-xs italic">{splits[c.field].remarks}</p>}
                </div>
              ))}
              {incoming.map((l, i) => (
                <div key={i} className="rounded-md border border-emerald-300 p-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-emerald-700 dark:text-emerald-400">{l.label}: {money(l.amount)} received</p>
                    {l.remove && <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-rose-600" title="Remove" disabled={removing !== null} onClick={() => void removeIncoming(i)}>{removing === i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}</Button>}
                  </div>
                  <p className="text-muted-foreground">from {l.from}{l.type && ` · ${l.type}`}{goLink(l.goKey, l.goMode)}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              {canOpen(field) && <Button onClick={() => startEdit(field)} disabled={!cell}><Pencil className="mr-1.5 h-4 w-4" /> Edit {cell?.label}</Button>}
            </div>
      </SheetContent>

      <Dialog open={!!lines} onOpenChange={(value) => !value && !saving && setLines(null)}>
        <DialogContent className="max-h-[92vh] min-h-[50vh] content-start overflow-y-auto p-8 sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Edit {cell?.label}</DialogTitle>
            <p className="text-sm text-muted-foreground">{storeCode} · {salesDate}{cell && !cell.manual && ` · Uploaded ${money(cell.uploaded)}`}</p>
          </DialogHeader>
          {lines && (
          <div className="space-y-4">
            {incoming.filter((l) => l.label === cell?.label).map((l, i) => (
              <div key={i} className="rounded-md border border-emerald-300 bg-emerald-50/50 px-3 py-2 text-sm dark:bg-emerald-950/20">
                <span className="font-medium text-emerald-700 dark:text-emerald-400">{money(l.amount)} received</span>
                <span className="text-muted-foreground"> from {l.from}{l.type && ` · ${l.type}`}</span>{goLink(l.goKey, l.goMode)}
              </div>
            ))}
            <div className="space-y-2">
              {lines.map((l, i) => (
                <Fragment key={i}>
                <div className="grid grid-cols-[1fr_1.2fr_1.2fr_1.2fr_auto] items-center gap-1.5">
                  <Input type="number" step="0.01" placeholder="Amount" value={l.amount} onChange={(e) => updateLine(i, { amount: e.target.value })} className="h-9 px-2 text-sm" />
                  <Popover open={storePicker === i} onOpenChange={(value) => setStorePicker(value ? i : null)}>
                    <PopoverTrigger asChild>
                      <button type="button" className={cn("flex h-9 items-center justify-between rounded-md border bg-background px-2 text-sm", !hasData(l) && "border-rose-400")}>
                        <span className="truncate">{l.storeCode || "Tech ID"}</span>
                        <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-72 p-0" align="start">
                      <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
                        <CommandInput placeholder="Search Tech ID or address..." />
                        <CommandList className="max-h-64">
                          <CommandEmpty>{dateStores[l.date] ? "No store has data on this date." : "Loading..."}</CommandEmpty>
                          <CommandGroup>
                            {(dateStores[l.date] ?? []).map(([store, label]) => (
                              <CommandItem key={store} value={label} onSelect={() => { updateLine(i, { storeCode: store }); setStorePicker(null); }}>
                                <Check className={cn("mr-2 h-4 w-4 shrink-0", l.storeCode === store ? "opacity-100" : "opacity-0")} />
                                <span className="truncate">{label}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <Input type="date" value={l.date} onChange={(e) => updateLine(i, { date: e.target.value })} className="h-9 px-1 text-sm" />
                  {ntidOnly ? <div className="flex h-9 items-center rounded-md border bg-muted px-2 text-xs text-muted-foreground">{EMPLOYEE_TYPE}</div> : !showTypes ? <div /> : <select value={l.typeId} onChange={(e) => (e.target.value === "new" ? setAddingType(i) : e.target.value === "manage" ? openManageTypes() : updateLine(i, needsEmployee(e.target.value) ? { typeId: e.target.value } : { typeId: e.target.value, ntid: "" }))} className="h-9 rounded-md border bg-background px-1 text-sm">
                    <option value="">{typeLabel}</option>
                    {fieldTypes.map((t) => (
                      <option key={t.id} value={String(t.id)}>{t.name}</option>
                    ))}
                    <option value="new">+ New {typeLabel.toLowerCase()}</option>
                    <option value="manage">✎ Edit / delete {typeLabel === "Category" ? "categories" : "types"}</option>
                  </select>}
                  <div className="flex">
                    {canSend && <Button variant="ghost" size="icon" className={cn("h-9 w-9", l.mode && "text-primary")} title="Send to" onClick={() => setSendRow(sendRow === i ? null : i)}><ArrowLeftRight className="h-3.5 w-3.5" /></Button>}
                    <Button variant="ghost" size="icon" className="h-9 w-9" title="Copy line" onClick={() => setLines([...lines.slice(0, i + 1), { ...l }, ...lines.slice(i + 1)])}><Copy className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-9 w-9" title="Delete line" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length === 1}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
                {canSend && (l.mode || sendRow === i) && (
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="text-xs text-muted-foreground">Send to</span>
                    <select value={l.mode} onChange={(e) => { updateLine(i, { mode: e.target.value, field: e.target.value ? field : "" }); if (!e.target.value) setSendRow(null); }} className={cn("h-8 rounded-md border bg-background px-1 text-sm", l.mode && "border-primary font-medium text-primary")}>
                      <option value="">{mode}</option>
                      <option value={otherMode}>{otherMode}</option>
                    </select>
                  </div>
                )}
                {needsEmployee(lineType(l)) && (
                  <Popover open={employeePicker === i} onOpenChange={(value) => setEmployeePicker(value ? i : null)}>
                    <PopoverTrigger asChild>
                      <button type="button" className={cn("flex h-9 w-full items-center justify-between rounded-md border bg-background px-2 text-sm", !l.ntid && "border-rose-400 text-muted-foreground")}>
                        <span className="truncate">{l.ntid ? [l.ntid, employeeName(l.ntid)].filter(Boolean).join(" · ") : "Select employee (NTID)"}</span>
                        <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-96 p-0" align="start">
                      <Command filter={(value, q) => (value.toLowerCase().includes(q.toLowerCase()) ? 1 : 0)}>
                        <CommandInput placeholder="Search NTID or name..." />
                        <CommandList className="max-h-64">
                          <CommandEmpty>{employees ? "No employee found." : "Loading..."}</CommandEmpty>
                          <CommandGroup>
                            {(employees ?? []).map((u) => (
                              <CommandItem key={u.id} value={`${u.email} ${u.fullName}`} onSelect={() => { updateLine(i, { ntid: u.email }); setEmployeePicker(null); }}>
                                <Check className={cn("mr-2 h-4 w-4 shrink-0", l.ntid === u.email ? "opacity-100" : "opacity-0")} />
                                <span className="truncate">{u.email} · {u.fullName}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                )}
                </Fragment>
              ))}
              <button type="button" onClick={() => setLines([...lines, { amount: "", storeCode, date: salesDate, typeId: "", ntid: "", mode: "", field: "" }])} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><Plus className="h-3.5 w-3.5" /> Add line</button>
            </div>

            {!balanced && <p className="text-sm font-medium text-rose-600">Lines total {money(linesTotal)} must equal {money(cell?.uploaded ?? 0)}</p>}
            {missingTarget && <p className="text-xs text-amber-600">Red Tech ID/Date is not in the loaded data.</p>}
            {missingEmployee && <p className="text-sm font-medium text-rose-600">{ntidOnly ? "Select an employee (NTID) for every chargeback line." : "Select an employee (NTID) for this type."}</p>}

            <div className="overflow-hidden rounded-md border">
              <div className="grid grid-cols-[1.3fr_1.5fr_1.6fr] gap-2 bg-muted px-3 py-2 text-xs font-semibold">
                <span>Store · Date</span><span>Difference</span><span>Status</span>
              </div>
              {changes.map((p) => (
                <div key={p.label} className="grid grid-cols-[1.3fr_1.5fr_1.6fr] items-center gap-2 border-t px-3 py-2 text-sm">
                  <span className="font-medium">{p.label}</span>
                  <span className="tabular-nums">{money(p.before.difference)} → <b>{money(p.after.difference)}</b></span>
                  <span><span className={statusColor(p.before.status)}>{p.before.status}</span> → <b className={statusColor(p.after.status)}>{p.after.status}</b></span>
                </div>
              ))}
              {previewLoading && <div className="flex items-center gap-2 border-t px-3 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading other dates...</div>}
            </div>

            <Textarea placeholder="Remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={4} className="text-sm" />
            {field === "envelope" && extra && <div className="rounded-md border bg-muted/30 p-3">{extra}</div>}

            <div className="flex justify-between gap-2">
              {splits[field] ? <Button variant="ghost" className="text-rose-600" disabled={saving} onClick={() => setConfirmRemove(true)}>Remove adjustment</Button> : <span />}
              <div className="flex gap-2">
                <Button variant="outline" disabled={saving} onClick={() => setLines(null)}>Cancel</Button>
                <Button onClick={save} disabled={!balanced || missingEmployee || saving}>{saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {saving ? "Saving..." : "Save"}</Button>
              </div>
            </div>
          </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmRemove} onOpenChange={(value) => !saving && setConfirmRemove(value)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove adjustment?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This will remove the {cell?.label} adjustment for {storeCode} · {salesDate}. The uploaded value stays as it is.</p>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setConfirmRemove(false)}>Cancel</Button>
            <Button variant="destructive" disabled={saving} onClick={() => void persist(null).then(() => setConfirmRemove(false))}>{saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addingType !== null} onOpenChange={(value) => { if (!value) { setAddingType(null); setNewType(""); } }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New {typeLabel.toLowerCase()}</DialogTitle>
          </DialogHeader>
          <Input autoFocus placeholder="e.g. Deposit Rent" value={newType} maxLength={100} onChange={(e) => setNewType(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addingType !== null && addType(addingType)} />
          <DialogFooter>
            <Button variant="outline" disabled={addingBusy} onClick={() => { setAddingType(null); setNewType(""); }}>Cancel</Button>
            <Button onClick={() => addingType !== null && addType(addingType)} disabled={!newType.trim() || addingBusy}>{addingBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={managingTypes} onOpenChange={(value) => !value && typeBusy === null && setManagingTypes(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit / delete {typeLabel === "Category" ? "categories" : "types"}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            {fieldTypes.filter((t) => t.name !== EMPLOYEE_TYPE).map((t) => (
              <div key={t.id} className="flex items-center gap-2">
                <Input value={typeNames[t.id] ?? t.name} maxLength={100} className="h-9" onChange={(e) => setTypeNames((prev) => ({ ...prev, [t.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && void renameType(t.id)} />
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Save name" disabled={typeBusy !== null || !(typeNames[t.id] ?? "").trim() || (typeNames[t.id] ?? "").trim() === t.name} onClick={() => void renameType(t.id)}>{typeBusy === t.id && confirmTypeId !== t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</Button>
                {confirmTypeId === t.id ? <Button variant="destructive" size="sm" className="h-9 shrink-0" disabled={typeBusy !== null} onClick={() => void removeType(t.id)}>{typeBusy === t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}</Button> : <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-rose-600" title="Delete type" disabled={typeBusy !== null} onClick={() => setConfirmTypeId(t.id)}><Trash2 className="h-4 w-4" /></Button>}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">A type used in saved adjustments cannot be deleted, but you can rename it.</p>
          <DialogFooter>
            <Button variant="outline" disabled={typeBusy !== null} onClick={() => setManagingTypes(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!entry} onOpenChange={(value) => !value && !saving && setEntry(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit {cell?.label}</DialogTitle>
            <p className="text-sm text-muted-foreground">{storeCode} · {salesDate} · saved in Manual Entries</p>
          </DialogHeader>
          {entryLoading ? <p className="py-4 text-center text-sm text-muted-foreground"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" />Loading...</p> : entry && (
            <div className="space-y-2">
              {entry.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_1.6fr_auto] items-center gap-1.5">
                  <Input type="number" step="0.01" placeholder="Amount" value={r.amount} onChange={(e) => setEntryRow(i, { amount: e.target.value })} className="h-9 text-sm" />
                  <Input placeholder="Remarks (optional)" value={r.remarks} onChange={(e) => setEntryRow(i, { remarks: e.target.value })} className="h-9 text-sm" />
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-rose-600" title="Delete" onClick={() => setEntry({ ...entry, rows: entry.rows.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              ))}
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-primary" onClick={() => setEntry({ ...entry, rows: [...entry.rows, { amount: "", remarks: "" }] })}><Plus className="mr-1 h-3.5 w-3.5" />Add line</Button>
            </div>
          )}
          <DialogFooter className="sm:justify-between">
            {entry?.original.length ? <Button variant="ghost" className="text-rose-600" disabled={saving || entryLoading} onClick={() => void saveEntry([])}>Remove adjustment</Button> : <span />}
            <div className="flex gap-2">
              <Button variant="outline" disabled={saving} onClick={() => setEntry(null)}>Cancel</Button>
              <Button disabled={saving || entryLoading} onClick={() => void saveEntry()}>{saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
