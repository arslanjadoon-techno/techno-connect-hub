/**
 * Daily Commission business dates.
 *
 * - The business calendar is Houston, Texas (America/Chicago, CST/CDT), never the browser's timezone.
 * - A daily commission snapshot is saved under the Houston date of its recalculation (backend
 *   BusinessDate.Today) and holds the sales of the day before. That earlier day is the business date.
 * - All dates here are "YYYY-MM-DD" strings. The one-day offset is applied only by snapshotDateFor /
 *   businessDateOfSnapshot, so it can never be applied twice.
 */

export const BUSINESS_TIME_ZONE = "America/Chicago";

/** Days between a business (sales) date and the snapshot date it is saved under */
export const DAILY_DATE_OFFSET = 1;

const houstonDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Houston calendar date of the given instant (default: now), whatever the browser timezone is */
export const houstonToday = (now: Date = new Date()): string => {
  const parts = houstonDateFormat.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};

/** Adds days to a "YYYY-MM-DD" date. Works on the date parts in UTC, so no timezone can shift the day */
export const addDaysToDate = (ymd: string, days: number): string => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** Snapshot (created_at) date that holds the given business date */
export const snapshotDateFor = (businessDate: string): string =>
  addDaysToDate(businessDate, DAILY_DATE_OFFSET);

/** Business date of a snapshot saved under the given created_at date */
export const businessDateOfSnapshot = (snapshotDate: string): string =>
  addDaysToDate(snapshotDate, -DAILY_DATE_OFFSET);

/** Latest business date: yesterday in Houston (today's snapshot holds yesterday's sales) */
export const latestBusinessDate = (now: Date = new Date()): string =>
  businessDateOfSnapshot(houstonToday(now));
