import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { schedulingService, toIsoDate, type ScheduleRow } from "@/services/portals/scheduling";
import {
  cellKind,
  formatDayHeader,
  PeriodPicker,
  ScheduleCell,
  SchedulingMessage,
  useSchedulePeriod,
} from "./components";

export default function MySchedulePage() {
  const period = useSchedulePeriod("week");
  const [row, setRow] = useState<ScheduleRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    schedulingService
      .getMySchedule(period.from, period.to)
      .then((res) => !cancelled && setRow(res.data))
      .catch((e: any) => !cancelled && setError(e?.message || "Could not load your schedule"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [period.from, period.to]);

  const textByDate = useMemo(() => {
    const map = new Map<string, string | null | undefined>();
    row?.days.forEach((d) => map.set(d.date.slice(0, 10), d.text));
    return map;
  }, [row]);

  const today = toIsoDate(new Date());

  return (
    <div className="animate-fade-in space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold">
            <CalendarDays className="h-6 w-6 text-primary" />
            My Schedule
          </h1>
          <p className="text-sm text-muted-foreground">
            {[row?.employeeName, row?.ntid && `NTID ${row.ntid}`, row?.market].filter(Boolean).join(" · ")}
          </p>
        </div>
        <PeriodPicker
          mode={period.mode}
          start={period.start}
          onModeChange={period.setMode}
          onChange={period.setStart}
        />
      </div>

      {error ? (
        <SchedulingMessage title="Schedule not available" message={error} />
      ) : loading ? (
        <div className="flex justify-center p-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {row && row.days.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No schedule has been uploaded for you for this {period.mode} yet.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {period.dates.map((date) => {
              const header = formatDayHeader(date);
              const text = textByDate.get(date);
              const kind = cellKind(text);
              return (
                <Card
                  key={date}
                  className={cn(
                    date === today && "ring-2 ring-primary",
                    kind === "off" && "bg-muted/40",
                    kind === "note" && "bg-amber-50 dark:bg-amber-950/20",
                  )}
                >
                  <CardContent className="flex min-h-[120px] flex-col gap-3 p-4">
                    <div className="text-center">
                      <div className="text-sm font-semibold">{header.weekday}</div>
                      <div className="text-xs text-muted-foreground">{header.date}</div>
                    </div>
                    <div className="flex flex-1 items-center justify-center">
                      <ScheduleCell text={text} className="text-sm" />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
