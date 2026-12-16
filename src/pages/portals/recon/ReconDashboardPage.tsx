import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { reconAdminService, salesReportService } from "@/services/portals/recon";
import type { ReconDashboard, ReconDashboardRow } from "@/services/portals/recon/types";
import { useReconDateRange } from "./useReconDateRange";

type Mode = "Cash" | "Card";
type View = "owner" | "store" | "items";

const ALL = "all";
const dashboardCache = new Map<string, ReconDashboard>();
const TYPE_LABELS: Record<string, string> = { envelope: "Envelope", short: "Short", chargeback: "Chargeback", expense: "Expense", over: "Over", accCoverage: "Acc Coverage", otherAdjustment: "Other Adjustment", smallBalance: "Small balance" };
const BAR_COLORS = ["#d9534f", "#e8a33d", "#2b6cc4", "#17a2a2", "#7b5cf0", "#8a93a3", "#2f9e5b", "#c05621"];
const CHANNELS: Record<Mode, [string, string][]> = { Cash: [["loomis", "Loomis"], ["twg", "TWG"], ["brinks", "Brinks"], ["superior", "Tidel/Superior"], ["envelope", "Envelope"]], Card: [["cardPoint", "CardPoint"], ["pioneer", "Pioneer"], ["clover", "Clover"]] };
const STORE_COLUMNS: Record<Mode, [string, string][]> = { Cash: [["loomis", "Loomis"], ["twg", "TWG"], ["brinks", "Brinks"], ["superior", "Tidel / Superior"], ["envelope", "Envelope"], ["smallBalance", "Small Balance"], ["chargeback", "Chargeback"], ["expense", "Expense"], ["short", "Short"], ["over", "Over"]], Card: [["cardPoint", "CardPoint"], ["pioneer", "Pioneer"], ["clover", "Clover"], ["smallBalance", "Small Balance"], ["chargeback", "Chargeback"], ["expense", "Expense"], ["short", "Short"], ["over", "Over"]] };
const BUCKETS: [string, number, number, string][] = [["0–7 days", 0, 7, "#2f9e5b"], ["8–30 days", 8, 30, "#e8a33d"], ["31–60 days", 31, 60, "#d9534f"], ["Over 60 days", 61, Infinity, "#9b2c2c"]];

const apiDate = (date: Date) => `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
const day = (value?: string | null) => (value ? String(value).slice(0, 10) : "");
const shortDay = (value?: string | null) => (value ? new Date(`${day(value)}T00:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "short" }).split(" ").reverse().join("-") : "-");
const dollars = (value: number, cents = false) => `${value < 0 ? "(" : ""}$${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}${value < 0 ? ")" : ""}`;
const amount = (value?: number) => (value ? `${value < 0 ? "(" : ""}${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${value < 0 ? ")" : ""}` : "—");
const pct = (part: number, whole: number) => (whole ? (part * 100) / whole : 0);
const bucketOf = (age: number) => BUCKETS.find(([, min, max]) => age >= min && age <= max)?.[0].replace(" days", "").replace("Over ", ">") ?? "";
const MONTHS = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, d.toLocaleDateString("en-US", { month: "long", year: "numeric" })] as [string, string]; });
const monthRange = (value: string) => { const [y, m] = value.split("-").map(Number); const end = new Date(y, m, 0); const today = new Date(); return { from: new Date(y, m - 1, 1), to: end > today ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : end }; };

const th = "whitespace-nowrap border-b border-slate-200 px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500";
const td = "whitespace-nowrap border-b border-slate-100 px-2 py-2 text-[13px] tabular-nums text-slate-800";

function Pill({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="relative">
      <div className="pointer-events-none flex h-8 items-center gap-1 rounded-md bg-white px-3 text-[13px] text-slate-700 shadow-sm">
        {label}: <span className="font-semibold text-slate-900">{value}</span> <span className="text-[10px] text-slate-500">▾</span>
      </div>
      <div className="absolute inset-0 opacity-0">{children}</div>
    </div>
  );
}

function PillSelect({ label, value, display, options, onChange }: { label: string; value: string; display: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <Pill label={label} value={display}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-8 w-full" />
        <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </Pill>
  );
}

function MultiPill({ label, allLabel, options, selected, onChange, single }: { label: string; allLabel: string; options: string[]; selected: string[]; onChange: (value: string[]) => void; single?: boolean }) {
  const [open, setOpen] = useState(false);
  const display = selected.length === 0 ? allLabel : selected.length === 1 ? selected[0] : `${selected.length} selected`;
  const toggle = (value: string) => {
    if (single) { onChange([value]); setOpen(false); return; }
    onChange(selected.includes(value) ? selected.filter((x) => x !== value) : [...selected, value]);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="flex h-8 items-center gap-1 rounded-md bg-white px-3 text-[13px] text-slate-700 shadow-sm">{label}: <span className="max-w-[170px] truncate font-semibold text-slate-900">{display}</span> <span className="text-[10px] text-slate-500">▾</span></button>
      </PopoverTrigger>
      <PopoverContent className="w-[250px] p-0" align="start">
        <Command>
          <CommandInput placeholder={`Search ${label.toLowerCase()}...`} />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              {!single && <CommandItem value={`__all ${allLabel}`} onSelect={() => onChange([])}><Checkbox checked={selected.length === 0} className="pointer-events-none mr-2" />{allLabel}</CommandItem>}
              {[...options].sort((a, b) => Number(selected.includes(b)) - Number(selected.includes(a))).map((o) => (
                <CommandItem key={o} value={o} onSelect={() => toggle(o)}>{!single && <Checkbox checked={selected.includes(o)} className="pointer-events-none mr-2" />}{o}</CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function Kpi({ label, value, note, color, noteTone }: { label: string; value: string; note?: ReactNode; color: string; noteTone?: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg bg-white shadow-sm">
      <div className="h-1" style={{ background: color }} />
      <div className="px-4 py-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        <div className="mt-1 text-[26px] font-bold leading-tight text-slate-900 tabular-nums">{value}</div>
        {note && <div className={cn("mt-0.5 text-xs text-slate-500", noteTone)}>{note}</div>}
      </div>
    </div>
  );
}

function Panel({ title, subtitle, children, className }: { title: string; subtitle?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-lg bg-white p-4 shadow-sm", className)}>
      <div className="text-[15px] font-semibold text-slate-900">{title}</div>
      {subtitle && <div className="mb-3 text-xs text-slate-500">{subtitle}</div>}
      {children}
    </div>
  );
}

function Bars({ rows, colors, max }: { rows: { label: string; value: number }[]; colors?: string[]; max?: number }) {
  const top = max ?? Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  return (
    <div className="space-y-2.5">
      {rows.map((r, i) => (
        <div key={r.label} className="grid grid-cols-[110px_1fr_90px] items-center gap-3 text-[13px]">
          <div className="truncate text-slate-700">{r.label}</div>
          <div className="h-3.5 rounded bg-slate-100"><div className="h-3.5 rounded" style={{ width: `${Math.max(2, (Math.abs(r.value) * 100) / top)}%`, background: colors?.[i] ?? BAR_COLORS[i % BAR_COLORS.length] }} /></div>
          <div className="text-right font-semibold tabular-nums text-slate-900">{dollars(r.value)}</div>
        </div>
      ))}
    </div>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone: "green" | "amber" | "red" }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", tone === "green" && "bg-emerald-50 text-emerald-700", tone === "amber" && "bg-amber-50 text-amber-700", tone === "red" && "bg-red-50 text-red-600")}>{children}</span>;
}

export default function ReconDashboardPage() {
  const { dateRange, setDateRange } = useReconDateRange();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") as View | null) ?? "owner";
  const mode: Mode = params.get("mode") === "Card" ? "Card" : "Cash";
  const market = params.get("market") ?? "";
  const marketList = market ? market.split(",") : [];
  const storesParam = params.get("stores") ?? "";
  const storeList = storesParam ? storesParam.split(",") : [];
  const store = params.get("store") ?? "";
  const update = (changes: Record<string, string>, push = false) => { const next = new URLSearchParams(params); Object.entries(changes).forEach(([k, v]) => (v && v !== ALL && !(k === "view" && v === "owner") && !(k === "mode" && v === "Cash") ? next.set(k, v) : next.delete(k))); setParams(next, { replace: !push }); };
  const setView = (v: View) => update({ view: v }, true);
  const setMode = (v: Mode) => update({ mode: v });
  const setMarket = (v: string[]) => update({ market: v.join(","), stores: "" });
  const setStores = (v: string[]) => update({ stores: v.join(",") });
  const [bucket, setBucket] = useState(ALL);
  const [markets, setMarkets] = useState<string[]>([]);
  const [data, setData] = useState<ReconDashboard | null>(null);
  const [storeData, setStoreData] = useState<ReconDashboard | null>(null);
  const [loading, setLoading] = useState(false);

  const range = dateRange?.from && dateRange?.to ? [apiDate(dateRange.from), apiDate(dateRange.to)] : null;
  const periodLabel = dateRange?.from && dateRange?.to ? (dateRange.from.getMonth() === dateRange.to.getMonth() && dateRange.from.getDate() === 1 ? dateRange.from.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : `${shortDay(apiDate(dateRange.from).replace(/\//g, "-"))} → ${shortDay(apiDate(dateRange.to).replace(/\//g, "-"))}`) : "";
  const salesLabel = mode === "Cash" ? "Cash Sales" : "Card Sales";
  const periodKey = dateRange?.from ? `${dateRange.from.getFullYear()}-${String(dateRange.from.getMonth() + 1).padStart(2, "0")}` : "";

  useEffect(() => {
    salesReportService.getMarkets().then(setMarkets).catch(() => setMarkets([]));
  }, []);

  const load = (storeCode: string, set: (result: ReconDashboard | null) => void) => {
    if (!range) return;
    const key = [mode, range[0], range[1], storeCode ? "" : market, storeCode ? "" : storesParam, storeCode].join("|");
    const cached = dashboardCache.get(key);
    if (cached) return set(cached);
    let active = true;
    setLoading(true);
    reconAdminService.getReconDashboard(mode, range[0], range[1], storeCode ? undefined : market || undefined, storeCode || undefined, storeCode ? undefined : storesParam || undefined)
      .then((result) => { dashboardCache.set(key, result); if (active) set(result); })
      .catch((error) => active && toast.error(error instanceof Error ? error.message : "Failed to load dashboard"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  };

  useEffect(() => load("", setData), [range?.[0], range?.[1], mode, market, storesParam]);

  useEffect(() => (store ? load(store, setStoreData) : setStoreData(null)), [range?.[0], range?.[1], mode, store]);

  const openStore = (code: string) => update({ view: "store", store: code }, true);
  const storeRows = storeData?.storeRows ?? [];
  const storeInfo = useMemo(() => {
    const sales = storeRows.reduce((s, r) => s + r.sales, 0);
    const received = storeRows.reduce((s, r) => s + r.received, 0);
    const difference = storeRows.reduce((s, r) => s + Math.abs(r.difference), 0);
    const pending = storeRows.filter((r) => r.pendingDays && r.difference);
    return { sales, received, difference, pending, reconciled: storeRows.length - storeRows.filter((r) => r.pendingDays).length, market: storeRows[0]?.market ?? "" };
  }, [storeRows]);
  const openItems = (data?.pendingItems ?? []).filter((r) => bucket === ALL || bucketOf(r.age) === bucket);

  const headers: Record<View, [string, string, string]> = {
    owner: ["Internal Audit", `Accounts Receivable Reconciliation — Owner Dashboard`, "All figures drill down: company → region → store → day → individual reconciling item"],
    store: ["Store Drill-Down", `Store ${store}${storeInfo.market ? ` — ${storeInfo.market}` : ""}`, `Daily ${salesLabel.toLowerCase()} reconciliation, same columns as the reconciliation sheet`],
    items: ["Exception Detail", "Open Reconciling Items — Full Detail", `Every dollar of the ${data ? dollars(data.difference) : ""} difference, item by item: where it sits and how old it is`],
  };

  return (
    <div className="min-h-full min-w-0 overflow-x-hidden bg-[#eef1f5]">
      <div className="bg-[#13233d] px-7 pb-4 pt-5 text-white">
        <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-sky-200/80">Techno Mobile · {headers[view][0]}</div>
        <div className="mt-1 text-[26px] font-bold leading-tight">{headers[view][1]}</div>
        <div className="text-[13px] text-slate-300">{headers[view][2]}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2 bg-[#1d3a5e] px-7 py-2.5">
        <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-100/80">Filters</span>
        <PillSelect label="Period" value={periodKey} display={periodLabel} options={MONTHS.some(([k]) => k === periodKey) ? MONTHS : [[periodKey, periodLabel], ...MONTHS]} onChange={(v) => setDateRange(monthRange(v))} />
        <PillSelect label="GL Account" value={mode} display={salesLabel} options={[["Cash", "Cash Sales"], ["Card", "Card Sales"]]} onChange={(v) => setMode(v as Mode)} />
        {view !== "store" && <MultiPill label="Region" allLabel="All Regions" options={[...new Set([...markets, ...(data?.markets ?? []).map((m) => m.name).filter(Boolean)])]} selected={marketList} onChange={setMarket} />}
        {view === "store" ? <MultiPill single label="Store" allLabel="Select store" options={data?.stores ?? []} selected={store ? [store] : []} onChange={(v) => openStore(v[0])} /> : <MultiPill label="Store" allLabel={`All Stores (${data?.stores.length ?? 0})`} options={data?.stores ?? []} selected={storeList} onChange={setStores} />}
        {view === "items" && <PillSelect label="Ageing" value={bucket} display={bucket === ALL ? "All" : bucket} options={[[ALL, "All"], ["0–7", "0–7"], ["8–30", "8–30"], ["31–60", "31–60"], [">60", "Over 60"]]} onChange={setBucket} />}
        <div className="ml-auto flex items-center gap-4 text-[12px] text-sky-100/90">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {view === "owner" ? <button className="hover:underline" onClick={() => setView("items")}>Open items →</button> : <button className="hover:underline" onClick={() => update({ view: "owner", store: "" }, true)}>← Back to owner summary</button>}
        </div>
      </div>

      {!data ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-500">{loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Select a period."}</div>
      ) : view === "owner" ? (
        <div className={cn("space-y-4 p-5", loading && "opacity-60")}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi color="#2b6cc4" label={`Total ${salesLabel} (RTPOS)`} value={dollars(data.sales)} note={`${data.stores.length} stores · ${data.daily.length} days`} />
            <Kpi color="#17a2a2" label="Total Received & Accounted" value={dollars(data.received)} note="Bank, safes, envelope & agreed items" />
            <Kpi color="#d9534f" label="Unreconciled Difference" value={dollars(data.difference)} note={<><span className="font-semibold text-red-500">{pct(data.difference, data.sales).toFixed(2)}% of sales</span> · target below 0.5%</>} />
            <Kpi color="#2f9e5b" label="Store-Days Reconciled" value={`${pct(data.reconciledDays, data.storeDays).toFixed(1)}%`} note={<><span className="font-semibold text-emerald-600">{data.reconciledDays.toLocaleString()}</span> of {data.storeDays.toLocaleString()} store-days</>} />
            <Kpi color="#e8a33d" label="Stores With Open Issues" value={String(data.pendingStores)} note={`of ${data.stores.length} stores`} />
            <Kpi color="#e8a33d" label="Oldest Open Item" value={data.pendingItems[0] ? `${data.pendingItems[0].age} days` : "-"} note={data.pendingItems[0] ? `${data.pendingItems[0].name} · ${shortDay(data.pendingItems[0].date)}` : undefined} />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.45fr_0.75fr_0.8fr]">
            <Panel title={`Daily ${salesLabel} vs Amounts Received — ${periodLabel}`} subtitle={<>Gap between the two lines is the day's unreconciled difference <span className="ml-2 text-[#2b6cc4]">●</span> {salesLabel} (RTPOS) <span className="ml-2 text-[#17a2a2]">●</span> Received & accounted</>}>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={data.daily.map((d) => ({ ...d, label: Number(day(d.date).slice(8)) }))} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid vertical={false} stroke="#e5e9f0" />
                  <XAxis dataKey="label" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: number) => dollars(v, true)} labelFormatter={(l) => `Day ${l}`} />
                  <Line dataKey="sales" name={`${salesLabel} (RTPOS)`} stroke="#2b6cc4" strokeWidth={2.5} dot={false} />
                  <Line dataKey="received" name="Received & accounted" stroke="#17a2a2" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Recon Status — Store-Days" subtitle={`${periodLabel}, ${salesLabel}`}>
              <div className="flex items-center gap-3">
                <div className="relative h-[170px] w-[170px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={[{ v: data.reconciledDays, c: "#2f9e5b" }, { v: data.storeDays - data.reconciledDays - data.notStartedDays, c: "#e8a33d" }, { v: data.notStartedDays, c: "#cbd2dc" }]} dataKey="v" innerRadius={58} outerRadius={80} startAngle={90} endAngle={-270} stroke="none">
                        {["#2f9e5b", "#e8a33d", "#cbd2dc"].map((c) => <Cell key={c} fill={c} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center"><div className="text-2xl font-bold text-slate-900">{Math.round(pct(data.reconciledDays, data.storeDays))}%</div><div className="text-[11px] text-slate-500">reconciled</div></div>
                </div>
                <div className="space-y-2 text-[13px] text-slate-600">
                  <div><span className="text-[#2f9e5b]">●</span> Reconciled — {data.reconciledDays.toLocaleString()}</div>
                  <div><span className="text-[#e8a33d]">●</span> Pending — {(data.storeDays - data.reconciledDays - data.notStartedDays).toLocaleString()}</div>
                  <div><span className="text-[#cbd2dc]">●</span> Not started — {data.notStartedDays.toLocaleString()}</div>
                </div>
              </div>
            </Panel>
            <Panel title="Unreconciled Difference by Item Type" subtitle="The manual columns of the spreadsheet, tracked as items">
              <Bars rows={data.byType.filter((t) => t.difference).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)).map((t) => ({ label: TYPE_LABELS[t.name] ?? t.name, value: t.difference }))} />
            </Panel>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <Panel title="Top 10 Stores — Highest Recon Issues" subtitle="Click a store to open its daily reconciliation">
              <table className="w-full">
                <thead><tr><th className={th}>Store</th><th className={th}>Region</th><th className={cn(th, "text-right")}>Difference</th><th className={cn(th, "text-right")}>% of Sales</th><th className={cn(th, "text-right")}>Oldest Item</th><th className={th}>Status</th></tr></thead>
                <tbody>
                  {data.topStores.map((s) => (
                    <tr key={s.name} className="cursor-pointer hover:bg-slate-50" onClick={() => openStore(s.name)}>
                      <td className={cn(td, "font-semibold")}>{s.name}</td>
                      <td className={td}>{s.market || "-"}</td>
                      <td className={cn(td, "text-right font-semibold")}>{dollars(s.difference)}</td>
                      <td className={cn(td, "text-right")}>{pct(s.difference, s.sales).toFixed(1)}%</td>
                      <td className={cn(td, "text-right")}>{s.age} days</td>
                      <td className={td}><Badge tone="amber">Open items</Badge></td>
                    </tr>
                  ))}
                  {!data.topStores.length && <tr><td colSpan={6} className="py-6 text-center text-sm text-slate-500">All reconciled.</td></tr>}
                </tbody>
              </table>
            </Panel>
            <Panel title="Regions Ranked by Recon Issues" subtitle={`Unreconciled difference, ${periodLabel}`}>
              <Bars rows={[...data.markets.filter((m) => m.difference).slice(0, 5).map((m) => ({ label: m.name || "-", value: m.difference })), ...(data.markets.filter((m) => m.difference).length > 5 ? [{ label: "Other regions", value: data.markets.filter((m) => m.difference).slice(5).reduce((s, m) => s + m.difference, 0) }] : [])]} colors={["#d9534f", "#e8a33d", "#2b6cc4", "#17a2a2", "#7b5cf0", "#8a93a3"]} />
              <div className="mt-4 text-xs text-slate-500">Total unreconciled: <span className="font-semibold text-red-500">{dollars(data.difference)}</span> · <button className="hover:underline" onClick={() => setView("items")}>Full exception list →</button></div>
            </Panel>
          </div>
        </div>
      ) : view === "store" ? (
        <div className={cn("space-y-4 p-5", loading && "opacity-60")}>
          {!store ? <div className="py-16 text-center text-sm text-slate-500">Select a store.</div> : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <Kpi color="#2b6cc4" label={`${salesLabel} — ${periodLabel}`} value={dollars(storeInfo.sales)} note="As per RTPOS" />
                <Kpi color="#17a2a2" label="Received & Accounted" value={dollars(storeInfo.received)} note="All channels and agreed items" />
                <Kpi color="#d9534f" label="Open Difference" value={dollars(storeInfo.difference)} note={<span className="font-semibold text-red-500">{pct(storeInfo.difference, storeInfo.sales).toFixed(1)}% of sales</span>} />
                <Kpi color="#2f9e5b" label="Days Reconciled" value={`${storeInfo.reconciled} / ${storeRows.length}`} note={`${storeRows.length - storeInfo.reconciled} days pending`} />
                <Kpi color="#e8a33d" label="Open Items" value={String(storeInfo.pending.length)} note={storeInfo.pending.length ? `Oldest: ${Math.max(...storeInfo.pending.map((r) => r.age))} days` : undefined} />
              </div>
              <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
                <Panel title={`Daily Reconciliation — ${periodLabel}`} subtitle="Bank columns are fed by the safe providers · manual columns are reconciling items · Difference and Status are calculated">
                  <div className="overflow-auto">
                    <table className="w-full">
                      <thead><tr><th className={th}>Date</th><th className={cn(th, "text-right")}>{salesLabel} (RTPOS)</th>{STORE_COLUMNS[mode].map(([k, l]) => <th key={k} className={cn(th, "text-right")}>{l}</th>)}<th className={cn(th, "text-right")}>Total</th><th className={cn(th, "text-right")}>Difference</th><th className={th}>Status</th></tr></thead>
                      <tbody>
                        {storeRows.map((r) => (
                          <tr key={r.date ?? ""}>
                            <td className={cn(td, "font-semibold")}>{shortDay(r.date)}</td>
                            <td className={cn(td, "text-right font-semibold")}>{amount(r.sales)}</td>
                            {STORE_COLUMNS[mode].map(([k]) => <td key={k} className={cn(td, "text-right")}>{amount(["chargeback", "expense", "short"].includes(k) ? Math.abs(r.fields?.[k] ?? 0) : k === "over" ? -Math.abs(r.fields?.[k] ?? 0) : r.fields?.[k])}</td>)}
                            <td className={cn(td, "text-right")}>{amount(r.received)}</td>
                            <td className={cn(td, "text-right font-semibold", r.difference && "text-red-600")}>{amount(r.difference)}</td>
                            <td className={td}>{r.pendingDays ? <Badge tone="amber">Pending</Badge> : <Badge tone="green">Reconciled</Badge>}</td>
                          </tr>
                        ))}
                        {!storeRows.length && <tr><td colSpan={STORE_COLUMNS[mode].length + 5} className="py-6 text-center text-sm text-slate-500">{loading ? "Loading..." : "No data."}</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </Panel>
                <div className="min-w-0 space-y-4">
                  <Panel title="Received by Channel" subtitle={`${periodLabel}, this store`}>
                    <Bars rows={CHANNELS[mode].map(([k, l]) => ({ label: l, value: storeRows.reduce((s, r) => s + (r.fields?.[k] ?? 0), 0) })).filter((c) => c.value).sort((a, b) => b.value - a.value)} colors={["#2b6cc4", "#e8a33d", "#17a2a2", "#7b5cf0", "#2f9e5b"]} />
                  </Panel>
                  <Panel title="Open Items — This Store" subtitle="Days with an unreconciled difference">
                    <table className="w-full">
                      <thead><tr><th className={th}>Date</th><th className={th}>Item</th><th className={cn(th, "text-right")}>Amount</th><th className={cn(th, "text-right")}>Age</th></tr></thead>
                      <tbody>
                        {[...storeInfo.pending].sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)).map((r) => (
                          <tr key={r.date ?? ""}><td className={td}>{shortDay(r.date)}</td><td className={td}>{r.difference > 0 ? "Short received" : "Over received"}</td><td className={cn(td, "text-right font-semibold")}>{dollars(r.difference, true)}</td><td className={cn(td, "text-right")}>{r.age} d</td></tr>
                        ))}
                        {!storeInfo.pending.length && <tr><td colSpan={4} className="py-4 text-center text-sm text-slate-500">No open items.</td></tr>}
                      </tbody>
                    </table>
                  </Panel>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className={cn("space-y-4 p-5", loading && "opacity-60")}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <Kpi color="#d9534f" label="Open Items — Total" value={dollars(openItems.reduce((s, r) => s + Math.abs(r.difference), 0))} note={`${openItems.length} items · ${new Set(openItems.map((r) => r.name)).size} stores`} />
            <Kpi color="#e8a33d" label="Aged Over 30 Days" value={dollars(openItems.filter((r) => r.age > 30).reduce((s, r) => s + Math.abs(r.difference), 0))} note={<><span className="font-semibold text-red-500">{openItems.filter((r) => r.age > 30).length} items</span> · escalation level 2</>} />
            <Kpi color="#2b6cc4" label="Short Received" value={dollars(openItems.filter((r) => r.difference > 0).reduce((s, r) => s + r.difference, 0))} note={`${openItems.filter((r) => r.difference > 0).length} items`} />
            <Kpi color="#17a2a2" label="Reconciled This Period" value={dollars(data.received)} note={`${data.reconciledDays.toLocaleString()} store-days closed`} />
            <Kpi color="#2f9e5b" label="Over Received" value={dollars(openItems.filter((r) => r.difference < 0).reduce((s, r) => s + r.difference, 0))} note={`${openItems.filter((r) => r.difference < 0).length} items`} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
            <Panel title={`Open Items (${openItems.length})`} subtitle="Ageing and status are system-calculated · click a store to open its daily reconciliation">
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full">
                  <thead className="sticky top-0 bg-white"><tr><th className={th}>Date</th><th className={th}>Store</th><th className={th}>Region</th><th className={th}>Type</th><th className={cn(th, "text-right")}>Amount $</th><th className={cn(th, "text-right")}>Age</th><th className={th}>Bucket</th><th className={th}>Status</th></tr></thead>
                  <tbody>
                    {openItems.map((r) => (
                      <tr key={`${r.name}|${r.date}`} className="cursor-pointer hover:bg-slate-50" onClick={() => openStore(r.name)}>
                        <td className={td}>{shortDay(r.date)}</td>
                        <td className={cn(td, "font-semibold")}>{r.name}</td>
                        <td className={td}>{r.market || "-"}</td>
                        <td className={td}>{r.difference > 0 ? "Short received" : "Over received"}</td>
                        <td className={cn(td, "text-right font-semibold")}>{amount(r.difference)}</td>
                        <td className={cn(td, "text-right")}>{r.age} d</td>
                        <td className={td}>{bucketOf(r.age)}</td>
                        <td className={td}><Badge tone="red">Open</Badge></td>
                      </tr>
                    ))}
                    {!openItems.length && <tr><td colSpan={8} className="py-6 text-center text-sm text-slate-500">No open items.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Panel>
            <div className="min-w-0 space-y-4">
              <Panel title="Ageing of Open Items" subtitle="By value">
                <Bars rows={BUCKETS.map(([label, min, max]) => ({ label, value: (data.pendingItems ?? []).filter((r) => r.age >= min && r.age <= max).reduce((s, r) => s + Math.abs(r.difference), 0) }))} colors={BUCKETS.map((b) => b[3])} />
              </Panel>
              <Panel title="How an Item Closes" subtitle="Built into the workflow">
                <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-slate-700">
                  <li>An item is created automatically when a day does not reconcile.</li>
                  <li>It is fixed in Sales Recon with a manual entry, adjustment or transfer.</li>
                  <li>It ages daily and escalates at 7, 30 and 60 days.</li>
                  <li>Small differences within the tolerance go to Small Balance.</li>
                </ol>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
