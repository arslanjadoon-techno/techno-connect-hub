import { useCallback, useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { reconAdminService } from "@/services/portals/recon";

const STORAGE_KEY = "reconDateRange";
let latestRange: DateRange | null = null;
let latestRequest: Promise<DateRange> | null = null;

const toDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function fromDay(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function monthOf(date: Date): DateRange {
  return { from: new Date(date.getFullYear(), date.getMonth(), 1), to: date };
}

function readSaved(): DateRange | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return saved?.from && saved?.to ? { from: fromDay(saved.from), to: fromDay(saved.to) } : undefined;
  } catch {
    return undefined;
  }
}

function writeSaved(range: DateRange | undefined) {
  try {
    if (range?.from) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ from: toDay(range.from), to: toDay(range.to ?? range.from) }));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

function loadLatestRange(): Promise<DateRange> {
  latestRequest ??= reconAdminService.getLatestSalesDate().then((date) => monthOf(date ? fromDay(date) : new Date())).catch(() => monthOf(new Date())).then((range) => (latestRange = range));
  return latestRequest;
}

export function useReconDateRange(share = false) {
  const [dateRange, setRange] = useState<DateRange | undefined>(() => readSaved() ?? latestRange ?? undefined);
  const [defaultRange, setDefaultRange] = useState<DateRange | undefined>(() => latestRange ?? undefined);

  useEffect(() => {
    let active = true;
    void loadLatestRange().then((range) => {
      if (!active) return;
      setDefaultRange(range);
      setRange((current) => current ?? range);
    });
    return () => {
      active = false;
    };
  }, []);

  const setDateRange = useCallback((range: DateRange | undefined) => {
    setRange(range);
    if (share) writeSaved(range);
  }, [share]);

  const resetDateRange = useCallback(() => {
    if (share) writeSaved(undefined);
    const saved = share ? undefined : readSaved();
    setRange(saved ?? latestRange ?? undefined);
    if (!saved && !latestRange) void loadLatestRange().then(setRange);
  }, [share]);

  return { dateRange, setDateRange, resetDateRange, defaultRange };
}
