import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { schedulingService, type ScheduleMarket, type SchedulePage } from "@/services/portals/scheduling";
import {
  formatDayHeader,
  PeriodPicker,
  ScheduleCell,
  SchedulingMessage,
  useScheduleAccess,
  useSchedulePeriod,
} from "./components";

const PAGE_SIZE = 50;
const UNLINKED = "unlinked";

/**
 * Grid in the same layout as the back-office sheet, paged by employee.
 * Back office: everyone (+ "Not linked" filter for NTIDs without an MIS account);
 * MM/DM: employees assigned to their market(s) in User Management.
 */
export default function TeamSchedulePage() {
  const { access, error: accessError, loading: accessLoading } = useScheduleAccess();
  const period = useSchedulePeriod("week");
  const [market, setMarket] = useState("all");
  const [markets, setMarkets] = useState<ScheduleMarket[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageNo, setPageNo] = useState(1);
  const [data, setData] = useState<SchedulePage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canView = access?.scope === "all" || access?.scope === "market";

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Any filter change goes back to page 1.
  useEffect(() => setPageNo(1), [period.from, period.to, market, debouncedSearch]);

  useEffect(() => {
    if (!canView) return;
    schedulingService
      .getMarkets()
      .then((res) => setMarkets(res.data ?? []))
      .catch(() => setMarkets([]));
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    schedulingService
      .getSchedule({
        from: period.from,
        to: period.to,
        marketId: market !== "all" && market !== UNLINKED ? Number(market) : undefined,
        unlinked: market === UNLINKED,
        search: debouncedSearch,
        page: pageNo,
        pageSize: PAGE_SIZE,
      })
      .then((res) => !cancelled && setData(res.data))
      .catch((e: any) => !cancelled && setError(e?.message || "Could not load schedules"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [canView, period.from, period.to, market, debouncedSearch, pageNo]);

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const cellMaps = useMemo(
    () =>
      rows.map((r) => {
        const map = new Map<string, string | null | undefined>();
        r.days.forEach((d) => map.set(d.date.slice(0, 10), d.text));
        return map;
      }),
    [rows],
  );

  if (accessLoading)
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (accessError) return <SchedulingMessage title="Scheduling unavailable" message={accessError} />;
  if (!canView)
    return (
      <SchedulingMessage
        title="Access required"
        message="Team schedules are available to back office and market / district managers."
      />
    );
  if (access?.scope === "market" && access.markets.length === 0)
    return (
      <SchedulingMessage
        title="No market assigned"
        message="You are not assigned to any market or district yet. Ask an administrator to assign one in User Management."
      />
    );

  const isMonth = period.mode === "month";

  return (
    <div className="animate-fade-in space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold">
            <Users className="h-6 w-6 text-primary" />
            Team Schedule
          </h1>
          <p className="text-sm text-muted-foreground">
            {access?.scope === "all" ? "All markets" : `Markets: ${access?.markets.map((m) => m.name).join(", ")}`} ·{" "}
            {total} employees
          </p>
        </div>
        <PeriodPicker
          mode={period.mode}
          start={period.start}
          onModeChange={period.setMode}
          onChange={period.setStart}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={market} onValueChange={setMarket}>
          <SelectTrigger className="w-[220px]">
            <SelectValue placeholder="Market" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All markets</SelectItem>
            {access?.scope === "all" && <SelectItem value={UNLINKED}>Not linked to MIS user</SelectItem>}
            {markets.map((m) => (
              <SelectItem key={m.id} value={String(m.id)}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="w-[260px] pl-9"
            placeholder="Search NTID or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {error ? (
        <SchedulingMessage title="Could not load schedules" message={error} />
      ) : (
        <div className="overflow-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="bg-primary/10 hover:bg-primary/10">
                <TableHead className="sticky left-0 z-10 min-w-[100px] bg-muted">NTID</TableHead>
                <TableHead className="min-w-[170px]">Name</TableHead>
                {period.dates.map((d) => {
                  const h = formatDayHeader(d);
                  return (
                    <TableHead key={d} className={isMonth ? "min-w-[150px] text-center" : "min-w-[180px] text-center"}>
                      <div className="font-semibold">{h.date}</div>
                      <div className="text-xs font-normal text-muted-foreground">{h.weekday}</div>
                    </TableHead>
                  );
                })}
                <TableHead className="min-w-[120px] text-center">Market</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && !loading ? (
                <TableRow>
                  <TableCell colSpan={period.dates.length + 3} className="py-10 text-center text-muted-foreground">
                    No schedules found for this {period.mode}.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r, i) => (
                  <TableRow key={r.ntid}>
                    <TableCell className="sticky left-0 z-10 bg-background font-medium">
                      <div>{r.ntid}</div>
                      {r.userId == null && (
                        <Badge variant="outline" className="mt-1 text-[10px] text-amber-600">
                          Not linked
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{r.employeeName}</TableCell>
                    {period.dates.map((d) => (
                      <TableCell key={d} className="px-2 py-2">
                        <ScheduleCell text={cellMaps[i]?.get(d)} />
                      </TableCell>
                    ))}
                    <TableCell className="text-center text-xs">{r.market}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-end gap-3 text-sm">
          <span className="text-muted-foreground">
            {(pageNo - 1) * PAGE_SIZE + 1}–{Math.min(pageNo * PAGE_SIZE, total)} of {total} employees
          </span>
          <Button
            variant="outline"
            size="icon"
            disabled={pageNo <= 1 || loading}
            onClick={() => setPageNo((p) => p - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>
            Page {pageNo} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="icon"
            disabled={pageNo >= pageCount || loading}
            onClick={() => setPageNo((p) => p + 1)}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
