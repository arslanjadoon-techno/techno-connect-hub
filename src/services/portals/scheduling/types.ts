/** "all" = back office (every employee, can upload), "market" = MM/DM, "self" = own schedule only. */
export type ScheduleScope = "all" | "market" | "self";

export interface ScheduleMarket {
  id: number;
  name: string;
}

export interface ScheduleAccess {
  /** false when the Scheduling portal is not assigned to the user in User Management. */
  hasAccess: boolean;
  scope: ScheduleScope;
  canUpload: boolean;
  ntid?: string | null;
  markets: ScheduleMarket[];
}

export interface ScheduleDay {
  date: string;
  /** Cell text exactly as in the uploaded sheet, e.g. "TECH231 - 231 SAN BENITO ST\n09:50 AM - 08:10 PM", "OFF". */
  text?: string | null;
}

export interface ScheduleRow {
  /** null while the NTID has no MIS account yet. */
  userId?: number | null;
  ntid: string;
  employeeName?: string | null;
  market?: string | null;
  days: ScheduleDay[];
}

export interface SchedulePage {
  items: ScheduleRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ScheduleQuery {
  from: string;
  to: string;
  marketId?: number;
  unlinked?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ScheduleSheetSummary {
  sheetName: string;
  employees: number;
  daysSaved: number;
  fromDate?: string | null;
  toDate?: string | null;
  /** ISO week numbers the sheet's dates fall in, e.g. [51, 52]. */
  weekNumbers: number[];
}

export interface ScheduleUploadResult {
  batchId: string;
  totalEmployees: number;
  totalDaysSaved: number;
  /** Rows written (one per employee per Monday-start week). */
  totalWeekRows: number;
  linkedEmployees: number;
  unlinkedNtids: string[];
  previouslyUnlinkedNowLinked: number;
  sheets: ScheduleSheetSummary[];
  warnings: string[];
}

/**
 * Client-side mirror of the backend's role rules, used only to decide which
 * sidebar items to show. The API enforces the real scope from the JWT.
 */
export function getSchedulingScope(roleName?: string | null, isGlobalAdmin = false): ScheduleScope {
  const role = String(roleName || "").toLowerCase().replace(/[\s_-]/g, "");
  if (isGlobalAdmin || role.includes("admin") || role.includes("backoffice")) return "all";
  if (role.includes("marketmanager") || role.includes("districtmanager") || role === "mm" || role === "dm")
    return "market";
  return "self";
}

// ── date helpers (local dates as yyyy-MM-dd, no timezone shifting) ──────────

export type SchedulePeriodMode = "week" | "month";

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(value: string, days: number): string {
  const d = parseIsoDate(value);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function addMonths(value: string, months: number): string {
  const d = parseIsoDate(value);
  return toIsoDate(new Date(d.getFullYear(), d.getMonth() + months, 1));
}

/** Monday of the week containing the date (company week = Monday - Sunday). */
export function mondayOf(value: string): string {
  const d = parseIsoDate(value);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toIsoDate(d);
}

/** Monday of the current week. */
export function currentWeekStart(): string {
  return mondayOf(toIsoDate(new Date()));
}

/** ISO-8601 week (Monday-first, same as the API), e.g. 2026-12-21 -> { year: 2026, week: 52 }. */
export function isoWeek(value: string): { year: number; week: number } {
  const d = parseIsoDate(value);
  // Thursday of this week decides the ISO year.
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const year = d.getFullYear();
  const jan4 = new Date(year, 0, 4);
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  return { year, week };
}

export function currentMonthStart(): string {
  const d = new Date();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}

/** Week = Monday - Sunday containing start; month = calendar month containing start. */
export function periodRange(mode: SchedulePeriodMode, start: string) {
  let from: string;
  let to: string;
  if (mode === "month") {
    const d = parseIsoDate(start);
    from = toIsoDate(new Date(d.getFullYear(), d.getMonth(), 1));
    to = toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  } else {
    from = mondayOf(start);
    to = addDays(from, 6);
  }
  const dates: string[] = [];
  for (let cur = from; cur <= to; cur = addDays(cur, 1)) dates.push(cur);
  return { from, to, dates };
}
