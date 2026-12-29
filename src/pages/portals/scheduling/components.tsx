import { useEffect, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  addDays,
  addMonths,
  currentMonthStart,
  currentWeekStart,
  isoWeek,
  mondayOf,
  parseIsoDate,
  periodRange,
  schedulingService,
  type ScheduleAccess,
  type SchedulePeriodMode,
} from "@/services/portals/scheduling";

export function useScheduleAccess() {
  const [access, setAccess] = useState<ScheduleAccess | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    schedulingService
      .getAccess()
      .then((res) => !cancelled && setAccess(res.data))
      .catch((e: any) => !cancelled && setError(e?.message || "Could not load access"));
    return () => {
      cancelled = true;
    };
  }, []);

  return { access, error, loading: !access && !error };
}

export function formatDayHeader(iso: string) {
  const d = parseIsoDate(iso);
  return {
    weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
    date: d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }),
  };
}

/** Week / month selection; every request is bounded to the selected period. */
export function useSchedulePeriod(initialMode: SchedulePeriodMode = "week") {
  const [mode, setModeState] = useState<SchedulePeriodMode>(initialMode);
  const [start, setStart] = useState(initialMode === "month" ? currentMonthStart() : currentWeekStart());
  const setMode = (next: SchedulePeriodMode) => {
    setModeState(next);
    setStart(next === "month" ? currentMonthStart() : currentWeekStart());
  };
  return { mode, setMode, start, setStart, ...periodRange(mode, start) };
}

/** Week = company week Monday - Sunday (any picked date snaps to its Monday); month = calendar month. */
export function PeriodPicker({
  mode,
  start,
  onModeChange,
  onChange,
}: {
  mode: SchedulePeriodMode;
  start: string;
  onModeChange: (mode: SchedulePeriodMode) => void;
  onChange: (start: string) => void;
}) {
  const step = (dir: -1 | 1) => onChange(mode === "month" ? addMonths(start, dir) : addDays(start, dir * 7));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-md border p-0.5">
        {(["week", "month"] as const).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? "default" : "ghost"}
            className="h-8 capitalize"
            onClick={() => mode !== m && onModeChange(m)}
          >
            {m}
          </Button>
        ))}
      </div>
      <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label={`Previous ${mode}`}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {mode === "month" ? (
        <Input
          type="month"
          className="w-[170px]"
          value={start.slice(0, 7)}
          onChange={(e) => e.target.value && onChange(`${e.target.value}-01`)}
        />
      ) : (
        <>
          <Input
            type="date"
            className="w-[160px]"
            value={mondayOf(start)}
            onChange={(e) => e.target.value && onChange(mondayOf(e.target.value))}
          />
          <span className="text-sm text-muted-foreground">
            to {formatDayHeader(addDays(mondayOf(start), 6)).date}
          </span>
          <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">
            Week {isoWeek(mondayOf(start)).week}
          </span>
        </>
      )}
      <Button variant="outline" size="icon" onClick={() => step(1)} aria-label={`Next ${mode}`}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onChange(mode === "month" ? currentMonthStart() : currentWeekStart())}
      >
        This {mode}
      </Button>
    </div>
  );
}

type CellKind = "work" | "off" | "note" | "empty";

export function cellKind(text?: string | null): CellKind {
  const value = (text || "").trim();
  if (!value) return "empty";
  if (value.toUpperCase() === "OFF") return "off";
  // Holidays / notes are a single word or line with no shift hours (e.g. "CHRISTMAS").
  if (!value.includes("\n") && !/\d{1,2}:\d{2}/.test(value)) return "note";
  return "work";
}

/** Shows the cell text exactly as uploaded, line breaks kept. */
export function ScheduleCell({ text, className }: { text?: string | null; className?: string }) {
  const kind = cellKind(text);
  return (
    <div
      className={cn(
        "whitespace-pre-line text-center text-xs leading-snug",
        kind === "off" && "font-semibold text-muted-foreground",
        kind === "note" && "font-semibold text-amber-600 dark:text-amber-400",
        kind === "empty" && "text-muted-foreground/60",
        className,
      )}
    >
      {kind === "empty" ? "—" : text}
    </div>
  );
}

export function SchedulingMessage({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <Card className="max-w-md">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <AlertCircle className="mb-3 h-10 w-10 text-amber-500" />
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    </div>
  );
}
