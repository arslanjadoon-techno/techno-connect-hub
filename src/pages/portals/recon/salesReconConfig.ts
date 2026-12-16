import type { ReconLock } from "@/services/portals/recon/types";
export const MANUAL_FIELDS = ["chargeback", "expense", "short", "over", "cashInHand", "accCoverage"] as const;
export const OTHER = "otherAdjustment";

export const MODES = {
  Cash: {
    salesParts: [["cashSales", "Cash Sale (RTPOS)"], ["batchClosing", "Batch Closing"]],
    salesLabel: "Cash Sales",
    sources: [["loomis", "Loomis", true], ["twg", "TWG", true], ["brinks", "Brinks", true], ["superior", "Tidel", false], ["envelope", "Envelope", false]],
    handGroup: ["superior", "envelope"] as readonly string[],
    expense: true,
    dsi: true,
    accCoverage: true,
    banks: [["loomis", "loomisBank"], ["twg", "twgBank"], ["brinks", "brinksBank"], ["superior", "superior"]],
    cashInHand: true,
  },
  Card: {
    salesParts: [["cardSales", "Card Sales (RTPOS)"]],
    salesLabel: "Card Sales",
    sources: [["cardPoint", "CardPoint", true], ["pioneer", "Pioneer", false], ["clover", "Clover", true]],
    handGroup: [] as readonly string[],
    expense: true,
    dsi: false,
    accCoverage: false,
    banks: [["cardPoint", "cardPointBank"], ["clover", "cloverBank"]],
    cashInHand: true,
  },
} as const;

export type Mode = keyof typeof MODES;
export type SalesReconView = "Reconciled" | "Verified";
export type ManualField = (typeof MANUAL_FIELDS)[number];

export const salesReconManualLabels = (mode: Mode) => [["CHARGEBACK", "chargeback"], ...(MODES[mode].expense ? [["EXPENSE", "expense"]] : []), ["SHORT", "short"], ["OVER", "over"], ...(MODES[mode].accCoverage ? [["ACC COVERAGE", "accCoverage"]] : [])] as [string, ManualField][];

export function salesReconFields(mode: Mode, view: SalesReconView): [string, string][] {
  const config = MODES[mode];
  const sourceLabel = (key: string) => config.sources.find(([k]) => k === key)?.[1] ?? key;
  if (view === "Verified") return [...config.sources.filter(([key]) => config.handGroup.includes(key)).map(([key, label]) => [key, label] as [string, string]), ...config.banks.filter(([key, bankKey]) => key !== bankKey).map(([key, bankKey]) => [bankKey, `${sourceLabel(key)} Bank`] as [string, string]), ...(config.cashInHand ? [["cashInHand", "Cash in Hand"] as [string, string]] : [])];
  return [...config.salesParts.slice(1).map(([key, label]) => [key, label] as [string, string]), ...(config.dsi ? [["dsiSales", "Other Sales"] as [string, string]] : []), ...config.sources.map(([key, label]) => [key, label] as [string, string]), ...salesReconManualLabels(mode).map(([label, field]) => [field, label.charAt(0) + label.slice(1).toLowerCase()] as [string, string]), [OTHER, "Other Adjustment"]];
}

export const FIELD_TYPE_IDS: Record<string, number> = { batchClosing: 1, loomis: 2, twg: 3, brinks: 4, superior: 5, envelope: 6, chargeback: 7, expense: 8, short: 9, over: 10, [OTHER]: 11, loomisBank: 12, twgBank: 13, brinksBank: 14, cashInHand: 15, cardPoint: 16, pioneer: 17, clover: 18, cardPointBank: 19, cloverBank: 20, dsiSales: 24, accCoverage: 27 };
export const fieldKeyById = (id?: number | null) => Object.keys(FIELD_TYPE_IDS).find((key) => FIELD_TYPE_IDS[key] === id) ?? "";
export const RECON_TYPE_IDS: Record<Mode, number> = { Cash: 1, Card: 2 };
export const otherModeOf = (mode: Mode): Mode => (mode === "Cash" ? "Card" : "Cash");
export const sendFields = (mode: Mode) => salesReconFields(mode, "Reconciled").filter(([field]) => field === OTHER);

export const DEFAULT_LOCK_TAT_DAYS = 15;
export function isDateLocked(locks: ReconLock[], fieldTypeId: number | undefined, date: string): boolean {
  if (!fieldTypeId) return false;
  const lock = locks.find((l) => l.fieldTypeId === fieldTypeId);
  if (!lock?.isActive) return false;
  const day = date.slice(0, 10);
  const from = lock?.allowFrom?.slice(0, 10);
  const to = lock?.allowTo?.slice(0, 10);
  if (from && to && day >= from && day <= to) return false;
  const until = new Date(`${day}T00:00:00`);
  until.setDate(until.getDate() + lock.tatDays);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return until < today;
}
