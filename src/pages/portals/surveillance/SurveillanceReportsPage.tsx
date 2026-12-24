import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { DataTable, type Column } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Plus,
  Eye,
  Store as StoreIcon,
  FileText,
  Paperclip,
  XCircle,
  UploadCloud,
  X,
  ShoppingBag,
  ShieldAlert,
  UserCheck,
  Clock,
  ArrowLeft,
  User as UserIcon,
  ShieldCheck,
  Phone,
  Mail,
  Building2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Send,
  Save,
  CheckCircle2,
  Star,
  AlertTriangle,
  Calendar,
  MapPin,
  MessageSquare,
  Search,
  UserPlus,
  Video,
  Loader2,
  ChevronsUpDown,
  Link2,
  RotateCcw,
} from "lucide-react";
import { FilterReset } from "@/components/filter-reset";
import { toast } from "sonner";
import {
  canAccessSurveillanceReports,
  getSurveillanceRole,
  getSurveillanceDefaultRoute,
  type SurveillanceReport,
  type SurveillanceRequest,
  type SurveillanceAttachment,
  type SurveillanceAuditRow,
  type SurveillanceAdditionalInvoice,
  type SurveillanceMarketOption,
  type SurveillancePriority,
  type SurveillanceRequestStatus,
} from "@/services/portals/surveillance";
import { surveillanceService } from "@/services/portals/surveillance/surveillance.service";
import {
  SurveillanceAuditFormSkeleton,
  SurveillanceListPageSkeleton,
} from "./SurveillanceSkeletons";

const PRIORITY_TONES: Record<SurveillancePriority, string> = {
  low: "bg-muted text-muted-foreground border-border",
  medium: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400",
  high: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400",
};

// Statuses for Surveillance Reports page
const STATUS_CONFIG: Record<
  SurveillanceRequestStatus,
  { label: string; tone: string; dotClass: string; textClass: string }
> = {
  Requested: {
    label: "Report Requested",
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  Pending: {
    label: "Pending",
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  Completed: {
    label: "Completed",
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
  "Report Requested": {
    label: "Report Requested",
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  "Report Received": {
    label: "Report Submitted",
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400",
    dotClass: "bg-sky-500",
    textClass: "text-sky-700 dark:text-sky-400",
  },
  Approved: {
    label: "Approved",
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
  Rejected: {
    label: "Rejected",
    tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400",
    dotClass: "bg-rose-500",
    textClass: "text-rose-700 dark:text-rose-400",
  },
};

function getInitials(name?: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatPriorityLabel(priority: SurveillancePriority): string {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}

function formatDisplayDate(raw?: string): string {
  if (!raw) return "—";
  const parsed = new Date(`${raw}T00:00:00`);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const fallback = new Date(raw);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return raw;
}

function formatDateTimeDisplay(raw?: string): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const datePart = parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timePart = parsed.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return `${datePart}, ${timePart}`;
  }
  return raw;
}

// Fallbacks only - the live lists come from the surveillance_lookup_options
// table (see surveillanceService.getLookupOptions), managed by a
// Surveillance Manager through "Manage Value Lists" so a new option doesn't
// need a code change. These stay in code purely so the dropdown isn't empty
// before that fetch resolves (or if it fails).
const TRANSACTION_TYPE_OPTIONS_FALLBACK = [
  "Phone",
  "Tablet",
  "HINT",
  "Accessories",
  "Activation",
  "Bill Payment",
  "LOA",
  "Client",
  "FEA",
  "MIM",
  "Phone Refund",
  "Tablet Refund",
  "HINT Refund",
  "Accessories Refund",
];

// Which Transaction Type values count as a device sale - mutable at runtime
// (see setDeviceTypeValues) because the Surveillance Manager can rename/add
// to the list; hasDeviceTypeSelected (used both inside and outside the
// component) always reads the current set rather than this hardcoded
// default.
let deviceTypeValues = new Set(["Phone", "Tablet", "HINT"]);
function setDeviceTypeValues(values: string[]) {
  deviceTypeValues = new Set(values);
}

const YES_NO_OPTIONS = [
  { value: "__empty__", label: "-" },
  { value: "YES", label: "YES" },
  { value: "NO", label: "NO" },
];

const CLIENT_TYPE_OPTIONS_FALLBACK = [
  { value: "__empty__", label: "-" },
  { value: "Buyer", label: "Buyer" },
  { value: "Non-Buyer", label: "Non-Buyer" },
  { value: "Absence of Customer", label: "Absence of Customer" },
  { value: "Presence of Another Customer", label: "Presence of Another Customer" },
];

const PAYMENT_TYPE_OPTIONS = [
  { value: "Cash", label: "Cash" },
  { value: "Card", label: "Card" },
  { value: "Mix Payment", label: "Mix Payment" },
];

const PITCH_QUALITY_OPTIONS = [
  { value: "__empty__", label: "-" },
  { value: "Good", label: "Good" },
  { value: "Average", label: "Average" },
  { value: "Poor", label: "Poor" },
];

type FraudCheckboxFieldKey =
  | "fraudTransactions"
  | "missOpportunity"
  | "paymentFraud"
  | "aalSwap"
  | "mim"
  | "onlineRejectedPayment"
  | "flipping"
  | "portIn"
  | "nonUp"
  | "smartPayMentioned"
  | "aalBillSame";

const FRAUD_VERIFICATION_ITEMS: {
  key: FraudCheckboxFieldKey;
  detailKey: `${FraudCheckboxFieldKey}Details`;
  label: string;
  notesPlaceholder: string;
}[] = [
  {
    key: "fraudTransactions",
    detailKey: "fraudTransactionsDetails",
    label: "Fraud Transaction",
    notesPlaceholder: "Fraud Transaction notes",
  },
  {
    key: "missOpportunity",
    detailKey: "missOpportunityDetails",
    label: "Miss Opportunity",
    notesPlaceholder: "Miss Opportunity notes",
  },
  {
    key: "paymentFraud",
    detailKey: "paymentFraudDetails",
    label: "Payment Fraud",
    notesPlaceholder: "Payment Fraud notes",
  },
  {
    key: "aalSwap",
    detailKey: "aalSwapDetails",
    label: "AAL Swap",
    notesPlaceholder: "AAL Swap notes",
  },
  {
    key: "mim",
    detailKey: "mimDetails",
    label: "MIM",
    notesPlaceholder: "MIM notes",
  },
  {
    key: "onlineRejectedPayment",
    detailKey: "onlineRejectedPaymentDetails",
    label: "Online/Rejected Payment",
    notesPlaceholder: "Online/Rejected Payment notes",
  },
  {
    key: "flipping",
    detailKey: "flippingDetails",
    label: "Flipping",
    notesPlaceholder: "Flipping notes",
  },
  {
    key: "portIn",
    detailKey: "portInDetails",
    label: "Port In",
    notesPlaceholder: "Port In notes",
  },
  {
    key: "nonUp",
    detailKey: "nonUpDetails",
    label: "Non-Up",
    notesPlaceholder: "Non-Up notes",
  },
  {
    key: "smartPayMentioned",
    detailKey: "smartPayMentionedDetails",
    label: "SmartPay Mentioned",
    notesPlaceholder: "SmartPay Mentioned notes",
  },
  {
    key: "aalBillSame",
    detailKey: "aalBillSameDetails",
    label: "AAL Bill Same",
    notesPlaceholder: "AAL Bill Same notes",
  },
];

function hasAnyActiveFraudItem(row: SurveillanceAuditRow): boolean {
  return FRAUD_VERIFICATION_ITEMS.some(
    (item) =>
      (row[item.key] || "").trim().toUpperCase() === "YES" ||
      Boolean((row[item.detailKey] || "").trim()),
  );
}

// Mirrors hasAnyActiveFraudItem for the "Sales Pitch & Bundle Verification"
// section - a row restored (from MMKV or the real backend) with any of these
// fields already filled in should reopen the toggle, not show it disabled
// while still holding the saved values underneath.
function hasAnyActiveSalesPitchItem(row: SurveillanceAuditRow): boolean {
  const isYes = (val?: string) => (val || "").trim().toUpperCase() === "YES";
  const nonEmpty = (val?: string) => {
    const s = (val || "").trim();
    return Boolean(s) && s !== "__empty__";
  };
  return (
    nonEmpty(row.pitchQuality) ||
    isYes(row.showingPhone) ||
    isYes(row.accOffered) ||
    isYes(row.maximize) ||
    isYes(row.bundleAccGiven) ||
    nonEmpty(row.bundleNb) ||
    nonEmpty(row.bundleStartB) ||
    nonEmpty(row.bundleEndB) ||
    nonEmpty(row.pitchNotes)
  );
}

type CustomDetailFieldKey =
  | "transType"
  | "clientType"
  | "pitchQuality"
  | "receipt"
  | "fraudTransactions"
  | "missOpportunity"
  | "paymentFraud"
  | "aalSwap"
  | "mim"
  | "onlineRejectedPayment"
  | "pitchNb"
  | "showingPhone"
  | "accOffered"
  | "maximize"
  | "flipping"
  | "bundleAccGiven"
  | "portIn"
  | "nonUp"
  | "smartPayMentioned"
  | "aalBillSame"
  | "offline";

type AuditRowDetailProp = `${CustomDetailFieldKey}Details`;

const CUSTOM_DETAIL_PROP_MAP: Record<CustomDetailFieldKey, AuditRowDetailProp> = {
  transType: "transTypeDetails",
  clientType: "clientTypeDetails",
  pitchQuality: "pitchQualityDetails",
  receipt: "receiptDetails",
  fraudTransactions: "fraudTransactionsDetails",
  missOpportunity: "missOpportunityDetails",
  paymentFraud: "paymentFraudDetails",
  aalSwap: "aalSwapDetails",
  mim: "mimDetails",
  onlineRejectedPayment: "onlineRejectedPaymentDetails",
  pitchNb: "pitchNbDetails",
  showingPhone: "showingPhoneDetails",
  accOffered: "accOfferedDetails",
  maximize: "maximizeDetails",
  flipping: "flippingDetails",
  bundleAccGiven: "bundleAccGivenDetails",
  portIn: "portInDetails",
  nonUp: "nonUpDetails",
  smartPayMentioned: "smartPayMentionedDetails",
  aalBillSame: "aalBillSameDetails",
  offline: "offlineDetails",
};

const CUSTOM_DETAIL_KEYS = Object.keys(CUSTOM_DETAIL_PROP_MAP) as CustomDetailFieldKey[];

function hydrateAuditRowDetails(
  row: SurveillanceAuditRow,
  reportFallback?: SurveillanceReport,
): SurveillanceAuditRow {
  const next: SurveillanceAuditRow = { ...row };
  for (const key of CUSTOM_DETAIL_KEYS) {
    const prop = CUSTOM_DETAIL_PROP_MAP[key];
    const existing =
      typeof row[prop] === "string"
        ? row[prop]
        : (row.otherDetails?.[key] ??
          (reportFallback ? (reportFallback[prop] as string | undefined) : undefined) ??
          "");
    next[prop] = existing;
  }
  return next;
}

function hasDeviceTypeSelected(raw: string | undefined): boolean {
  return (raw || "")
    .split(/\s*\/\s*/)
    .some((s) => deviceTypeValues.has(s.trim()));
}

function hasCustomInTransType(raw: string | undefined): boolean {
  return (raw || "")
    .split(/\s*\/\s*/)
    .some((s) => {
      const low = s.trim().toLowerCase();
      return low === "custom" || low === "other";
    });
}

function getRowCustomDetail(row: SurveillanceAuditRow, fieldKey: CustomDetailFieldKey): string {
  const prop = CUSTOM_DETAIL_PROP_MAP[fieldKey];
  const direct = row[prop];
  if (typeof direct === "string") return direct;
  return row.otherDetails?.[fieldKey] || "";
}

function normalizeCustomOption(val: string | undefined): string {
  const trimmed = (val || "").trim();
  if (!trimmed || trimmed === "__empty__") return "";
  if (trimmed === "Other") return "Custom";
  return trimmed;
}

function normalizePitchQualitySelectValue(raw: string | undefined): string {
  const s = (raw || "").trim().toLowerCase();
  if (!s || s === "__empty__" || s === "-" || s === "—" || s === "not observed") return "";
  if (s === "good") return "Good";
  if (s === "avg" || s === "average" || s === "fair") return "Average";
  if (s === "poor" || s === "bad") return "Poor";
  return (raw || "").trim();
}

function createEmptyAdditionalInvoice(): SurveillanceAdditionalInvoice {
  return {
    id: `add-inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    invoice: "",
    bdiTime: "",
    transType: "",
    invoiceAmount: "",
    totalTaken: "",
    difference: "$0.00",
    paymentType: "Cash",
    cash: "",
    card: "",
    receipt: "",
  };
}

function normalizeClientType(raw: string | undefined, b?: string, nb?: string): string {
  const trimmed = (raw || "").trim();
  if (trimmed === "Buyer" || trimmed === "Billable") return "Buyer";
  if (trimmed === "Non-Buyer" || trimmed === "Non Billable") return "Non-Buyer";
  if (trimmed === "Absence of Customer") return "Absence of Customer";
  if (trimmed === "Presence of Another Customer") return "Presence of Another Customer";
  if (trimmed) return trimmed;
  if (b?.trim().toUpperCase() === "B") return "Buyer";
  if (nb?.trim().toUpperCase() === "NB") return "Non-Buyer";
  return "";
}

function TransactionTypeMultiSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (nextVal: string) => void;
}) {
  const [open, setOpen] = useState(false);

  const selectedList = useMemo(
    () =>
      (value || "")
        .split(/\s*\/\s*/)
        .map((s) => s.trim())
        .filter(Boolean),
    [value],
  );

  const toggleOption = (opt: string) => {
    const exists = selectedList.includes(opt);
    const next = exists ? selectedList.filter((item) => item !== opt) : [...selectedList, opt];
    onChange(next.join(" / "));
  };

  const displayString = selectedList.join(" / ");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={displayString || "-"}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-xs shadow-xs transition-colors hover:bg-accent/40 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <span
            className={`truncate text-left ${
              displayString ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {displayString || "-"}
          </span>
          {displayString ? (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
              title="Clear selection"
            >
              <X className="h-3 w-3" />
            </span>
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-1.5"
      >
        <div className="max-h-64 overflow-y-auto space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <span>- (Clear Selection)</span>
          </button>
          {options.map((opt) => {
            const checked = selectedList.includes(opt);
            return (
              <label
                key={opt}
                className="flex items-center gap-2 rounded px-2 py-1.5 cursor-pointer text-xs text-foreground hover:bg-accent"
              >
                <Checkbox checked={checked} onCheckedChange={() => toggleOption(opt)} />
                <span className="flex-1 truncate">{opt}</span>
              </label>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function StandardSelect({
  label,
  required = false,
  options,
  value,
  onValueChange,
}: {
  label: string;
  required?: boolean;
  options: { value: string; label: string }[];
  value: string | undefined;
  onValueChange: (val: string) => void;
}) {
  const selectVal = !value || value === "__empty__" ? "__empty__" : value;

  return (
    <div className="space-y-1">
      <Label className="text-[11px] font-semibold">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Select value={selectVal} onValueChange={(v) => onValueChange(v === "__empty__" ? "" : v)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// Search-as-you-type "Rep Name" picker - queries TechnoUserManagement's
// users table server-side (2+ characters) instead of loading the whole
// roster up front, same pattern as the Validate & Assign agent picker.
function RepNameCombobox({
  label,
  required = false,
  value,
  onValueChange,
}: {
  label: string;
  required?: boolean;
  value: string | undefined;
  onValueChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      surveillanceService
        .getSalesReps(q)
        .then((reps) => setResults(reps.map((r) => ({ value: r.fullName, label: r.fullName }))))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open]);

  return (
    <div className="space-y-1">
      <Label className="text-[11px] font-semibold">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-9 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-xs text-foreground hover:bg-accent"
          >
            <span
              className={`flex-1 text-left truncate ${value ? "text-foreground" : "text-muted-foreground"}`}
            >
              {value || "Search rep name..."}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="w-(--radix-popover-trigger-width) min-w-(--radix-popover-trigger-width) p-0"
          align="start"
        >
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Type 2+ characters to search..."
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              <CommandEmpty>
                {loading
                  ? "Searching..."
                  : query.trim().length < 2
                    ? "Type at least 2 characters to search."
                    : "No matching users found."}
              </CommandEmpty>
              <CommandGroup>
                {results.map((r) => (
                  <CommandItem
                    key={r.value}
                    value={r.value}
                    onSelect={() => {
                      onValueChange(r.value);
                      setOpen(false);
                    }}
                    className="text-xs"
                  >
                    {r.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// Same label/required/options/value/onValueChange contract as StandardSelect,
// but renders inline radio buttons instead of a dropdown - used for Pitch
// Quality and the Yes/No fields in Sales Pitch & Bundle Verification. The
// leading "__empty__"/"-" placeholder entry from the shared options arrays
// (YES_NO_OPTIONS, PITCH_QUALITY_OPTIONS) is skipped here - a radio group
// already supports "nothing selected" without needing an explicit option for it.
function StandardRadioGroup({
  label,
  required = false,
  options,
  value,
  onValueChange,
}: {
  label: string;
  required?: boolean;
  options: { value: string; label: string }[];
  value: string | undefined;
  onValueChange: (val: string) => void;
}) {
  const selectVal = !value || value === "__empty__" ? "" : value;
  const realOptions = options.filter((opt) => opt.value !== "__empty__");

  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <RadioGroup
        value={selectVal}
        onValueChange={onValueChange}
        className="grid grid-flow-col auto-cols-max gap-x-4 gap-y-1"
      >
        {realOptions.map((opt) => {
          const itemId = `${label}-${opt.value}`.replace(/\s+/g, "-");
          return (
            <div key={opt.value} className="flex items-center gap-1.5">
              <RadioGroupItem value={opt.value} id={itemId} />
              <Label htmlFor={itemId} className="text-xs font-normal cursor-pointer select-none">
                {opt.label}
              </Label>
            </div>
          );
        })}
      </RadioGroup>
    </div>
  );
}

function parseCurrencyNumber(raw: string | undefined): { valid: boolean; value: number } {
  if (!raw || !raw.trim()) return { valid: false, value: 0 };
  const trimmed = raw.trim();
  const isParenNegative = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === "." || cleaned === "-.") {
    return { valid: false, value: 0 };
  }
  const num = parseFloat(cleaned);
  if (Number.isNaN(num)) return { valid: false, value: 0 };
  return { valid: true, value: isParenNegative ? -Math.abs(num) : num };
}

function calculateDifferenceDisplay(invoiceAmountRaw: string, totalTakenRaw: string): string {
  const inv = parseCurrencyNumber(invoiceAmountRaw);
  const taken = parseCurrencyNumber(totalTakenRaw);
  if (!inv.valid && !taken.valid) return "$0.00";
  const diff = (taken.valid ? taken.value : 0) - (inv.valid ? inv.value : 0);
  if (Math.abs(diff) < 0.005) return "$0.00";
  if (diff < 0) return `-$${Math.abs(diff).toFixed(2)}`;
  return `$${diff.toFixed(2)}`;
}

function normalizePaymentTypeSelection(
  paymentType?: string,
  cash?: string,
  card?: string,
): "Cash" | "Card" | "Mix Payment" {
  const pt = (paymentType || "").trim();
  if (pt === "Card" || pt === "Cash" || pt === "Mix Payment") {
    return pt;
  }
  const hasCard = Boolean(card && card.trim() && card.trim().toLowerCase() !== "card");
  const hasCash = Boolean(cash && cash.trim() && cash.trim().toLowerCase() !== "cash");
  if (hasCard && hasCash) return "Mix Payment";
  if (hasCard) return "Card";
  return "Cash";
}

function sanitizePaymentInputValue(
  raw: string | undefined,
  fallbackTotalTaken?: string,
): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.toLowerCase() === "cash" || trimmed.toLowerCase() === "card") {
    return (fallbackTotalTaken || "").trim();
  }
  return trimmed;
}

function computeTotalTakenFromPayments(
  paymentType: string | undefined,
  cashRaw: string | undefined,
  cardRaw: string | undefined,
): string {
  const pt = normalizePaymentTypeSelection(paymentType, cashRaw, cardRaw);
  const cashParsed = parseCurrencyNumber(cashRaw);
  const cardParsed = parseCurrencyNumber(cardRaw);
  if (pt === "Card") {
    return cardParsed.valid ? `$${cardParsed.value.toFixed(2)}` : "";
  }
  if (pt === "Mix Payment") {
    if (!cashParsed.valid && !cardParsed.valid) return "";
    const sum =
      (cashParsed.valid ? cashParsed.value : 0) + (cardParsed.valid ? cardParsed.value : 0);
    return `$${sum.toFixed(2)}`;
  }
  return cashParsed.valid ? `$${cashParsed.value.toFixed(2)}` : "";
}

function calculatePaymentDifferenceDisplay(
  invoiceAmountRaw: string | undefined,
  paymentType: string | undefined,
  cashRaw: string | undefined,
  cardRaw: string | undefined,
): string {
  const totalTakenStr = computeTotalTakenFromPayments(paymentType, cashRaw, cardRaw);
  return calculateDifferenceDisplay(invoiceAmountRaw || "", totalTakenStr);
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function parse24HourValue(raw: string | undefined): {
  hour: string;
  minute: string;
  hasValue: boolean;
} {
  if (!raw || !raw.trim()) {
    return { hour: "09", minute: "00", hasValue: false };
  }
  const str = raw.trim();
  const match12 = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = match12[2];
    const p = match12[3].toUpperCase();
    if (p === "PM" && h < 12) h += 12;
    if (p === "AM" && h === 12) h = 0;
    const hStr = String(Math.max(0, Math.min(23, h))).padStart(2, "0");
    return { hour: hStr, minute: m, hasValue: true };
  }
  const match24 = str.match(/^(\d{1,2}):(\d{2})/);
  if (match24) {
    const h24 = Math.max(0, Math.min(23, parseInt(match24[1], 10)));
    const m = match24[2];
    return { hour: String(h24).padStart(2, "0"), minute: m, hasValue: true };
  }
  return { hour: "09", minute: "00", hasValue: false };
}

function parseTimeToMinutes(timeStr: string | undefined): number | null {
  if (!timeStr || !timeStr.trim()) return null;
  const s = timeStr.trim();
  const match = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const ampm = match[3]?.toUpperCase();
    if (ampm === "PM" && hours < 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }
  return null;
}

function calculateElapsedTime(timeIn: string | undefined, timeOut: string | undefined): string {
  const startMins = parseTimeToMinutes(timeIn);
  const endMins = parseTimeToMinutes(timeOut);
  if (startMins === null || endMins === null) return "";

  // Rep movements happen within a single shift, so an end time earlier than
  // the start time is invalid input — not an overnight span.
  const diffMins = endMins - startMins;
  if (diffMins < 0) return "";

  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;

  if (hours === 0 && mins === 0) {
    return "0 mins";
  }
  if (hours === 0) {
    return `${mins} min${mins === 1 ? "" : "s"}`;
  }
  if (mins === 0) {
    return `${hours} hr${hours === 1 ? "" : "s"}`;
  }
  return `${hours} hr${hours === 1 ? "" : "s"} ${mins} min${mins === 1 ? "" : "s"}`;
}

function isTimingEndBeforeStart(start: string | undefined, end: string | undefined): boolean {
  const startMins = parseTimeToMinutes(start);
  const endMins = parseTimeToMinutes(end);
  return startMins !== null && endMins !== null && endMins < startMins;
}

/** Store Left: rep goes out first, then comes back in. Back Room: rep goes in first, then out. */
function getRepTimingLabels(timingType: string | undefined): { start: string; end: string } {
  return timingType === "Back Room"
    ? { start: "Time In", end: "Time Out" }
    : { start: "Time Out", end: "Time In" };
}

function AmPmTimePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (nextVal: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const parsed = parse24HourValue(value);

  const commitTime = (h: string, m: string) => {
    onChange(`${h}:${m}`);
  };

  return (
    <Popover open={disabled ? false : open} onOpenChange={disabled ? undefined : setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={`flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-xs shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring ${
            disabled
              ? "opacity-50 cursor-not-allowed bg-muted/20"
              : "hover:bg-accent/40"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {parsed.hasValue ? (
              <span className="font-mono font-medium text-foreground">
                {`${parsed.hour}:${parsed.minute}`}
              </span>
            ) : (
              <span className="text-muted-foreground font-mono font-medium">--:--</span>
            )}
          </span>
          {value && value.trim() ? (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Clear time"
            >
              <X className="h-3 w-3" />
            </span>
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-[272px] p-3 space-y-3">
        {/* Live Preview Header (24-Hour Format) */}
        <div className="flex items-center justify-between border-b pb-2">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-semibold font-mono text-foreground">
              {parsed.hasValue ? `${parsed.hour}:${parsed.minute}` : "Select Time (24h)"}
            </span>
          </div>
          {parsed.hasValue && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline"
            >
              Reset (-)
            </button>
          )}
        </div>

        {/* 24-Hour (00-23) & Minute (00-59) Selector */}
        <div className="grid grid-cols-12 gap-2.5">
          {/* Hours (00-23) */}
          <div className="col-span-7 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Hour (00–23)
            </div>
            <div className="grid grid-cols-4 gap-1 max-h-[156px] overflow-y-auto pr-1">
              {HOURS_24.map((h) => {
                const selected = parsed.hasValue && parsed.hour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => commitTime(h, parsed.minute)}
                    className={`h-7 rounded text-xs font-mono font-medium transition-colors ${
                      selected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "border border-border/60 bg-card hover:bg-accent text-foreground"
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minutes (00-59 scrollable) */}
          <div className="col-span-5 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Minute
            </div>
            <div className="grid grid-cols-2 gap-1 max-h-[156px] overflow-y-auto pr-1">
              {MINUTES_60.map((m) => {
                const selected = parsed.hasValue && parsed.minute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => commitTime(parsed.hour, m)}
                    className={`h-7 rounded text-xs font-mono font-medium transition-colors ${
                      selected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "border border-border/60 bg-card hover:bg-accent text-foreground"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t pt-2">
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(false)}
            className="h-7 px-3 text-xs font-medium"
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatSurveillanceDate(raw?: string): string {
  const str = (raw || "").split(" - ")[0]?.trim() || "";
  if (!str) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mmm = MONTH_SHORT_NAMES[now.getMonth()];
    const yyyy = now.getFullYear();
    return `${dd} ${mmm}, ${yyyy}`;
  }

  const alreadyFormatted = str.match(/^(\d{1,2})\s+([A-Za-z]{3}),?\s+(\d{4})$/);
  if (alreadyFormatted) {
    const dd = alreadyFormatted[1].padStart(2, "0");
    const mmm =
      alreadyFormatted[2].charAt(0).toUpperCase() + alreadyFormatted[2].slice(1, 3).toLowerCase();
    const yyyy = alreadyFormatted[3];
    return `${dd} ${mmm}, ${yyyy}`;
  }

  const ymdMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymdMatch) {
    const yyyy = Number(ymdMatch[1]);
    const monthIdx = Number(ymdMatch[2]) - 1;
    const dd = String(Number(ymdMatch[3])).padStart(2, "0");
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${dd} ${MONTH_SHORT_NAMES[monthIdx]}, ${yyyy}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mmm = MONTH_SHORT_NAMES[parsed.getMonth()];
    const yyyy = parsed.getFullYear();
    return `${dd} ${mmm}, ${yyyy}`;
  }

  return str;
}

export type RepTimingType = "Store Left" | "Back Room";

export interface RepTimingRow {
  id: string;
  repName: string;
  timingType: RepTimingType;
  timeIn: string;
  timeOut: string;
  timeLeft: string;
  timeReturned: string;
  backRoomTimeIn: string;
  backRoomTimeOut: string;
  totalTime?: string;
}

function syncRepTimingDerivedFields(
  base: Pick<RepTimingRow, "id" | "repName" | "timingType" | "timeIn" | "timeOut"> & { totalTime?: string },
): RepTimingRow {
  const isBackRoom = base.timingType === "Back Room";
  const calculated = calculateElapsedTime(base.timeIn, base.timeOut);
  return {
    id: base.id,
    repName: base.repName,
    timingType: base.timingType,
    timeIn: base.timeIn,
    timeOut: base.timeOut,
    timeLeft: isBackRoom ? "" : base.timeIn,
    timeReturned: isBackRoom ? "" : base.timeOut,
    backRoomTimeIn: isBackRoom ? base.timeIn : "",
    backRoomTimeOut: isBackRoom ? base.timeOut : "",
    // When both times are present the calculation is authoritative (blank if invalid);
    // otherwise keep any previously saved total.
    totalTime:
      base.timeIn?.trim() && base.timeOut?.trim() ? calculated : calculated || base.totalTime || "",
  };
}

function hydrateRepTimingRow(raw: {
  id?: string;
  repName?: string;
  timingType?: RepTimingType;
  timeIn?: string;
  timeOut?: string;
  timeLeft?: string;
  timeReturned?: string;
  backRoomTimeIn?: string;
  backRoomTimeOut?: string;
  totalTime?: string;
}): RepTimingRow {
  const id = raw.id || `rep-timing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const repName = raw.repName || "";
  const hasBackRoom = Boolean(
    (raw.backRoomTimeIn && raw.backRoomTimeIn.trim()) ||
      (raw.backRoomTimeOut && raw.backRoomTimeOut.trim()),
  );
  const timingType: RepTimingType =
    raw.timingType === "Back Room" || raw.timingType === "Store Left"
      ? raw.timingType
      : hasBackRoom
        ? "Back Room"
        : "Store Left";
  const timeIn =
    raw.timeIn !== undefined
      ? raw.timeIn
      : timingType === "Back Room"
        ? raw.backRoomTimeIn || ""
        : raw.timeLeft || "";
  const timeOut =
    raw.timeOut !== undefined
      ? raw.timeOut
      : timingType === "Back Room"
        ? raw.backRoomTimeOut || ""
        : raw.timeReturned || "";
  return syncRepTimingDerivedFields({ id, repName, timingType, timeIn, timeOut, totalTime: raw.totalTime });
}

function createEmptyRepTimingRow(): RepTimingRow {
  return syncRepTimingDerivedFields({
    id: `rep-timing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    repName: "",
    timingType: "Store Left",
    timeIn: "",
    timeOut: "",
    totalTime: "",
  });
}

export interface CameraUptimeRow {
  id: string;
  cameraName: string;
  onlineTime: string;
  offlineTime: string;
}

function createEmptyCameraUptimeRow(): CameraUptimeRow {
  return {
    id: `cam-uptime-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    cameraName: "",
    onlineTime: "",
    offlineTime: "",
  };
}

// Dropdowns default to "" ("-"), except Payment Type which defaults to "Cash"
function createEmptyAuditRow(
  storeName: string,
  marketName: string,
  defaultDate?: string,
): SurveillanceAuditRow {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    additionalInvoices: [],
    date: formatSurveillanceDate(defaultDate),
    marketName: marketName || "",
    storeName: storeName || "",
    invoice: "",
    cashTime: "",
    time: "",
    bdiTime: "",
    salesRep: "",
    transType: "",
    transTypeDetails: "",
    deviceQuantity: "",
    clientType: "",
    clientTypeDetails: "",
    nb: "",
    b: "",
    invoiceAmount: "",
    totalTaken: "",
    paymentType: "Cash",
    cash: "",
    card: "",
    difference: "$0.00",
    receipt: "",
    receiptDetails: "",
    splitPayments: "",
    fraudTransactions: "",
    fraudTransactionsDetails: "",
    refundInvoice: "",
    missOpportunity: "",
    missOpportunityDetails: "",
    paymentFraud: "",
    paymentFraudDetails: "",
    aalSwap: "",
    aalSwapDetails: "",
    mim: "",
    mimDetails: "",
    notes: "",
    pitchNb: "",
    pitchNbDetails: "",
    pitchNotes: "",
    pitchQuality: "",
    pitchQualityDetails: "",
    showingPhone: "",
    showingPhoneDetails: "",
    accOffered: "",
    accOfferedDetails: "",
    maximize: "",
    maximizeDetails: "",
    flipping: "",
    flippingDetails: "",
    bundleNb: "",
    bundleStartB: "",
    bundleEndB: "",
    bundleAccGiven: "",
    bundleAccGivenDetails: "",
    portIn: "",
    portInDetails: "",
    nonUp: "",
    nonUpDetails: "",
    smartPayMentioned: "",
    smartPayMentionedDetails: "",
    aalBillSame: "",
    aalBillSameDetails: "",
    onlineRejectedPayment: "",
    onlineRejectedPaymentDetails: "",
    nameOfRepLeaving: "",
    timeLeft: "",
    timeReturned: "",
    backRoomTimeIn: "",
    backRoomTimeOut: "",
    offline: "",
    offlineDetails: "",
    attachments: [],
  };
}

function toSelectVal(val: string | undefined): string {
  if (!val || !val.trim()) return "__empty__";
  return val;
}

function fromSelectVal(val: string): string {
  return val === "__empty__" ? "" : val;
}

function buildFallbackRowFromReport(
  report: SurveillanceReport,
  fallbackMarket?: string,
): SurveillanceAuditRow {
  const ctTrimmed = (report.clientType || "").trim();
  const isCustomClient =
    ctTrimmed.toLowerCase() === "custom" || ctTrimmed.toLowerCase() === "other";
  const isBuyer = ctTrimmed === "Buyer" || ctTrimmed === "Billable";
  const isNonBuyer = ctTrimmed === "Non-Buyer" || ctTrimmed === "Non Billable";
  const isAbsence = ctTrimmed === "Absence of Customer";
  const isPresence = ctTrimmed === "Presence of Another Customer";
  const isCash = report.paymentMode === "Cash";
  const isCard = report.paymentMode === "Card";
  const yesNoOrCustom = (v?: string) => {
    if (!v) return "";
    const low = v.trim().toLowerCase();
    if (low === "custom" || low === "other") return "Custom";
    if (low === "yes") return "YES";
    if (low === "no") return "NO";
    return v.trim();
  };
  const pqTrimmed = (report.pitchQuality || "").trim();
  const normalizedPitchQuality =
    pqTrimmed.toLowerCase() === "custom" || pqTrimmed.toLowerCase() === "other"
      ? "Custom"
      : normalizePitchQualitySelectValue(pqTrimmed);

  return {
    id: `${report.id}-row-1`,
    date: report.date,
    marketName: report.marketName || fallbackMarket || "",
    storeName: report.storeName,
    invoice: report.invoiceNo,
    cashTime: report.cashTime,
    time: report.time,
    bdiTime: report.bdiTime,
    salesRep: report.salesRep,
    transType: report.transType,
    transTypeDetails: report.transTypeDetails || "",
    clientType: isCustomClient
      ? "Custom"
      : isBuyer
        ? "Buyer"
        : isAbsence
          ? "Absence of Customer"
          : isPresence
            ? "Presence of Another Customer"
            : isNonBuyer
              ? "Non-Buyer"
              : ctTrimmed,
    clientTypeDetails: report.clientTypeDetails || "",
    nb: isCustomClient || isBuyer || isAbsence || isPresence ? "" : "NB",
    b: isBuyer ? "B" : "",
    invoiceAmount: report.invoiceAmount,
    totalTaken: report.totalTaken,
    paymentType:
      report.paymentMode === "Split"
        ? "Mix Payment"
        : report.paymentMode === "Cash"
          ? "Cash"
          : report.paymentMode === "Card"
            ? "Card"
            : "",
    cash: isCash ? report.totalTaken : "",
    card: isCard ? report.totalTaken : "",
    difference: report.difference || "$0.00",
    receipt: yesNoOrCustom(report.receipt),
    receiptDetails: report.receiptDetails || "",
    splitPayments: yesNoOrCustom(report.splitPayments),
    fraudTransactions: yesNoOrCustom(report.fraudTransactions),
    fraudTransactionsDetails: report.fraudTransactionsDetails || "",
    refundInvoice:
      report.refundInvoice && report.refundInvoice.toLowerCase() !== "no"
        ? report.refundInvoice
        : "",
    missOpportunity: yesNoOrCustom(report.missOpportunity),
    missOpportunityDetails: report.missOpportunityDetails || "",
    paymentFraud: yesNoOrCustom(report.paymentFraud),
    paymentFraudDetails: report.paymentFraudDetails || "",
    aalSwap: yesNoOrCustom(report.aalSwap),
    aalSwapDetails: report.aalSwapDetails || "",
    mim: yesNoOrCustom(String(report.mim)),
    mimDetails: report.mimDetails || "",
    notes: report.notes || "",
    pitchNb: yesNoOrCustom(report.pitchNb),
    pitchNbDetails: report.pitchNbDetails || "",
    pitchQuality: normalizedPitchQuality,
    pitchQualityDetails: report.pitchQualityDetails || "",
    pitchNotes: report.pitchNotes || "",
    showingPhone: yesNoOrCustom(report.showingPhone),
    showingPhoneDetails: report.showingPhoneDetails || "",
    accOffered: yesNoOrCustom(report.accOffered),
    accOfferedDetails: report.accOfferedDetails || "",
    maximize: yesNoOrCustom(report.maximize),
    maximizeDetails: report.maximizeDetails || "",
    flipping: yesNoOrCustom(report.flipping),
    flippingDetails: report.flippingDetails || "",
    bundleNb: report.bundleNb && report.bundleNb !== "None" ? report.bundleNb : "",
    bundleStartB: report.bundleStartB && report.bundleStartB !== "—" ? report.bundleStartB : "",
    bundleEndB: report.bundleEndB && report.bundleEndB !== "—" ? report.bundleEndB : "",
    bundleAccGiven: yesNoOrCustom(report.bundleAccGiven),
    bundleAccGivenDetails: report.bundleAccGivenDetails || "",
    portIn: yesNoOrCustom(report.portIn),
    portInDetails: report.portInDetails || "",
    nonUp: yesNoOrCustom(report.nonUp),
    nonUpDetails: report.nonUpDetails || "",
    smartPayMentioned: yesNoOrCustom(report.smartPayMentioned),
    smartPayMentionedDetails: report.smartPayMentionedDetails || "",
    aalBillSame: yesNoOrCustom(report.aalBillSame),
    aalBillSameDetails: report.aalBillSameDetails || "",
    onlineRejectedPayment: yesNoOrCustom(report.onlineRejectedPayment),
    onlineRejectedPaymentDetails: report.onlineRejectedPaymentDetails || "",
    nameOfRepLeaving:
      report.nameOfRepLeaving && report.nameOfRepLeaving !== "None" ? report.nameOfRepLeaving : "",
    timeLeft: report.timeLeft && report.timeLeft !== "—" ? report.timeLeft : "",
    timeReturned: report.timeReturned && report.timeReturned !== "—" ? report.timeReturned : "",
    backRoomTimeIn:
      report.backRoomTimeIn && report.backRoomTimeIn !== "—" ? report.backRoomTimeIn : "",
    backRoomTimeOut:
      report.backRoomTimeOut && report.backRoomTimeOut !== "—" ? report.backRoomTimeOut : "",
    offline: yesNoOrCustom(report.offline),
    offlineDetails: report.offlineDetails || "",
    attachments: report.attachments,
  };
}

export default function SurveillanceReportsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [requests, setRequests] = useState<SurveillanceRequest[]>([]);
  const [reports, setReports] = useState<SurveillanceReport[]>([]);
  const [marketOptions, setMarketOptions] = useState<SurveillanceMarketOption[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  // Transaction Type / Client Type / Fraud Check Type - managed by a
  // Surveillance Manager via "Manage Value Lists" instead of hardcoded here.
  // Each falls back to the original hardcoded list until the fetch resolves,
  // so the form never shows an empty dropdown.
  const [transactionTypeOptions, setTransactionTypeOptions] = useState<string[]>(
    TRANSACTION_TYPE_OPTIONS_FALLBACK,
  );
  const [clientTypeOptions, setClientTypeOptions] =
    useState<{ value: string; label: string }[]>(CLIENT_TYPE_OPTIONS_FALLBACK);
  // Fraud Check Type entries beyond the original fixed 11 - rendered as
  // extra checkboxes alongside FRAUD_VERIFICATION_ITEMS, saved into each
  // row's dynamicFraudFlags instead of a dedicated column.
  const [dynamicFraudCheckTypes, setDynamicFraudCheckTypes] = useState<
    { value: string; label: string }[]
  >([]);

  useEffect(() => {
    const fixedFraudKeys = new Set(FRAUD_VERIFICATION_ITEMS.map((item) => item.key as string));
    surveillanceService
      .getLookupOptions("TransactionType")
      .then((options) => {
        if (options.length === 0) return;
        setTransactionTypeOptions(options.map((o) => o.value));
        const deviceTypes = options.filter((o) => o.isDeviceType).map((o) => o.value);
        if (deviceTypes.length > 0) setDeviceTypeValues(deviceTypes);
      })
      .catch(() => {
        /* keep the hardcoded fallback */
      });
    surveillanceService
      .getLookupOptions("ClientType")
      .then((options) => {
        if (options.length === 0) return;
        setClientTypeOptions([
          { value: "__empty__", label: "-" },
          ...options.map((o) => ({ value: o.value, label: o.label || o.value })),
        ]);
      })
      .catch(() => {
        /* keep the hardcoded fallback */
      });
    surveillanceService
      .getLookupOptions("FraudCheckType")
      .then((options) => {
        setDynamicFraudCheckTypes(
          options
            .filter((o) => !fixedFraudKeys.has(o.value))
            .map((o) => ({ value: o.value, label: o.label || o.value })),
        );
      })
      .catch(() => {
        /* no extra fraud checks beyond the fixed 11 */
      });
  }, []);

  // Drill-down state: null = main table, non-null = Report Detail view
  const [selectedDetail, setSelectedDetail] = useState<SurveillanceRequest | null>(null);

  // Editable Report Form state (opened when clicking "Submit Report" inside Report Details)
  const [isEditingReport, setIsEditingReport] = useState(false);
  const [editableRows, setEditableRows] = useState<SurveillanceAuditRow[]>([]);

  // Summed across every audit row currently in the form - drives both the
  // totals footer and whether Difference Notes becomes mandatory (> +/- $5).
  const totalAuditAmount = useMemo(
    () =>
      editableRows.reduce((sum, row) => {
        const parsed = parseCurrencyNumber(row.invoiceAmount);
        return sum + (parsed.valid ? parsed.value : 0);
      }, 0),
    [editableRows],
  );
  const totalAuditDifference = useMemo(
    () =>
      editableRows.reduce((sum, row) => {
        const parsed = parseCurrencyNumber(row.difference);
        return sum + (parsed.valid ? parsed.value : 0);
      }, 0),
    [editableRows],
  );
  // Counts every invoice number actually entered - the primary row invoice
  // plus any additional invoices under it - not just the row count.
  const totalAuditInvoiceCount = useMemo(
    () =>
      editableRows.reduce((sum, row) => {
        const primaryCount = (row.invoice || "").trim() ? 1 : 0;
        const additionalCount = (row.additionalInvoices || []).filter((addInv) =>
          (addInv.invoice || "").trim(),
        ).length;
        return sum + primaryCount + additionalCount;
      }, 0),
    [editableRows],
  );
  const isDifferenceNotesRequired = Math.abs(totalAuditDifference) > 5;
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [savedRowTimestamps, setSavedRowTimestamps] = useState<Record<string, string>>({});
  const [dirtyRowIds, setDirtyRowIds] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);
  // Real backend report id for the audit currently being edited - set once
  // the first audit row is saved (saveReportProgress creates the report as
  // Status "Draft"). Required before Floor Presence / Camera Uptime can be
  // saved to the server.
  const [draftReportId, setDraftReportId] = useState<string | undefined>(undefined);
  // Full-screen blocking overlay shown while any backend mutation on this page
  // is in flight (row save, rep timing/camera log save, submit). Initial page
  // load and form load use dedicated Skeleton Loaders instead.
  const [blockingMessage, setBlockingMessage] = useState<string | null>(null);
  const [loadingAuditForm, setLoadingAuditForm] = useState<boolean>(false);
  const blockingOverlay = blockingMessage ? (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 rounded-xl bg-background/30 backdrop-blur-[2px]">
      <Loader2 className="h-9 w-9 animate-spin text-primary" />
      <p className="text-sm font-semibold text-foreground drop-shadow-sm">{blockingMessage}</p>
    </div>
  ) : null;

  // Submit Report list view filters (Market + Clickable KPI Card filter)
  const [marketFilter, setMarketFilter] = useState<string>("all");
  const [cardFilter, setCardFilter] = useState<
    "all" | "submitted" | "pending" | "rejected" | "approved"
  >("all");

  // Top / bottom store open & close time fields
  const [headerStoreOpenTime, setHeaderStoreOpenTime] = useState<string>("");
  const [headerStoreCloseTime, setHeaderStoreCloseTime] = useState<string>("");

  // Loomis Machine & Safe Locker URL fields
  const [loomisMachineUrl, setLoomisMachineUrl] = useState<string>("");
  const [safeLockerUrl, setSafeLockerUrl] = useState<string>("");
  const [differenceNotes, setDifferenceNotes] = useState<string>("");

  // Standalone Floor Presence & Rep Timings rows
  const [repTimingRows, setRepTimingRows] = useState<RepTimingRow[]>([
    createEmptyRepTimingRow(),
  ]);
  const [isFloorPresenceEnabled, setIsFloorPresenceEnabled] = useState<boolean>(false);
  const [isTimingSectionDirty, setIsTimingSectionDirty] = useState<boolean>(false);
  const [, setIsTimingSectionSaved] = useState<boolean>(false);

  // Standalone Camera Uptime Logs rows
  const [cameraUptimeRows, setCameraUptimeRows] = useState<CameraUptimeRow[]>([
    createEmptyCameraUptimeRow(),
  ]);
  const [isCameraUptimeEnabled, setIsCameraUptimeEnabled] = useState<boolean>(false);
  const [isCameraUptimeDirty, setIsCameraUptimeDirty] = useState<boolean>(false);
  const [, setIsCameraUptimeSaved] = useState<boolean>(false);

  const [fraudSectionEnabledByRow, setFraudSectionEnabledByRow] = useState<Record<string, boolean>>(
    {},
  );
  const [salesPitchSectionEnabledByRow, setSalesPitchSectionEnabledByRow] = useState<
    Record<string, boolean>
  >({});
  const [headerGeneralNotes, setHeaderGeneralNotes] = useState<string>("");

  // Autosave header fields + Floor Presence / Camera Uptime + Loomis / Safe Locker URLs to
  // MMKV so pausing mid-audit (closing the form, coming back later) doesn't
  // lose anything beyond the audit rows, which saveDraftRow already covers.
  useEffect(() => {
    if (!isEditingReport || !selectedDetail) return;
    surveillanceService.saveSessionMeta(selectedDetail.id, {
      headerStoreOpenTime,
      headerStoreCloseTime,
      headerGeneralNotes,
      loomisMachineUrl,
      safeLockerUrl,
      differenceNotes,
      repTimingRows,
      cameraUptimeRows,
      isFloorPresenceEnabled,
      isCameraUptimeEnabled,
    });
  }, [
    isEditingReport,
    selectedDetail,
    headerStoreOpenTime,
    headerStoreCloseTime,
    headerGeneralNotes,
    loomisMachineUrl,
    safeLockerUrl,
    differenceNotes,
    repTimingRows,
    cameraUptimeRows,
    isFloorPresenceEnabled,
    isCameraUptimeEnabled,
  ]);

  const markets = useMemo(
    () =>
      Array.from(
        new Set(marketOptions.map((m) => m.name?.trim()).filter((n): n is string => Boolean(n))),
      ).sort(),
    [marketOptions],
  );

  const metrics = useMemo(() => {
    return {
      total: requests.length,
      submitted: requests.filter(
        (r) => r.status === "Report Received" || r.status === "Approved" || r.status === "Rejected",
      ).length,
      pending: requests.filter((r) => r.status === "Report Requested").length,
      rejected: requests.filter(
        (r) => r.status === "Rejected" || r.reportStatus === "Rejected",
      ).length,
      approved: requests.filter((r) => r.status === "Approved").length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (marketFilter !== "all" && r.marketName !== marketFilter) {
        return false;
      }
      if (cardFilter === "submitted") {
        return (
          r.status === "Report Received" || r.status === "Approved" || r.status === "Rejected"
        );
      }
      if (cardFilter === "pending") {
        return r.status === "Report Requested";
      }
      if (cardFilter === "rejected") {
        return r.status === "Rejected" || r.reportStatus === "Rejected";
      }
      if (cardFilter === "approved") {
        return r.status === "Approved";
      }
      return true;
    });
  }, [requests, marketFilter, cardFilter]);

  const reloadAgentRequests = async () => {
    try {
      setRequests(await surveillanceService.getRequests());
    } catch (error) {
      toast.error(`Failed to load surveillance requests: ${(error as Error).message}`);
    }
  };

  const reloadReports = async () => {
    try {
      setReports(await surveillanceService.getReports());
    } catch (error) {
      toast.error(`Failed to load surveillance reports: ${(error as Error).message}`);
    }
  };

  const reloadMarkets = async () => {
    try {
      setMarketOptions(await surveillanceService.getMarkets());
    } catch (error) {
      toast.error(`Failed to load markets: ${(error as Error).message}`);
    }
  };

  // Load agent requests, reports, and markets from the backend on mount. The
  // "Rep Name" picker searches on demand (RepNameCombobox) rather than loading
  // the whole user roster here.
  useEffect(() => {
    Promise.all([reloadAgentRequests(), reloadReports(), reloadMarkets()]).finally(() => {
      setDataLoaded(true);
      setBlockingMessage(null);
    });
  }, []);

  // Listen for resubmitRequestId passed from detail view navigation
  useEffect(() => {
    if (!dataLoaded) return;
    const resubmitId = (location.state as { resubmitRequestId?: string } | null)?.resubmitRequestId;
    if (resubmitId) {
      const targetReq = requests.find((r) => r.id === resubmitId);
      if (targetReq) {
        setSelectedDetail(targetReq);
        handleOpenEditableForm(targetReq);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoaded, location.state]);

  // Automatically restore active MMKV draft session after an unexpected refresh
  useEffect(() => {
    if (!dataLoaded) return;
    const activeSession = surveillanceService.getActiveDraftSession();
    if (!activeSession?.isEditing || !activeSession.requestId) return;

    const targetReq = requests.find(
      (r) => r.id === activeSession.requestId && r.status === "Report Requested",
    );
    if (!targetReq) {
      surveillanceService.clearActiveDraftSession();
      return;
    }

    const savedRecords = surveillanceService.getDraftRows(targetReq.id);
    if (savedRecords.length === 0) return;

    const restoredRows = savedRecords.map((rec) => {
      const resolvedPt = normalizePaymentTypeSelection(
        rec.row.paymentType,
        rec.row.cash,
        rec.row.card,
      );
      const cleanCash = sanitizePaymentInputValue(
        rec.row.cash,
        resolvedPt === "Cash" ? rec.row.totalTaken : "",
      );
      const cleanCard = sanitizePaymentInputValue(
        rec.row.card,
        resolvedPt === "Card" ? rec.row.totalTaken : "",
      );
      const computedTaken = computeTotalTakenFromPayments(resolvedPt, cleanCash, cleanCard);
      return hydrateAuditRowDetails({
        ...rec.row,
        date: formatSurveillanceDate(rec.row.date || targetReq.incidentDate),
        marketName: rec.row.marketName?.trim() || targetReq.marketName || "",
        storeName: rec.row.storeName?.trim() || targetReq.storeName || "",
        clientType: normalizeClientType(rec.row.clientType, rec.row.b, rec.row.nb),
        paymentType: resolvedPt,
        cash: cleanCash,
        card: cleanCard,
        totalTaken: computedTaken,
        difference: calculatePaymentDifferenceDisplay(
          rec.row.invoiceAmount,
          resolvedPt,
          cleanCash,
          cleanCard,
        ),
        attachments: rec.row.attachments ? [...rec.row.attachments] : [],
      });
    });
    const timestamps: Record<string, string> = {};
    const expanded: Record<string, boolean> = {};
    const initialFraudOpen: Record<string, boolean> = {};
    const initialPitchOpen: Record<string, boolean> = {};
    for (const rec of savedRecords) {
      timestamps[rec.row.id] = rec.savedAt;
      expanded[rec.row.id] = true;
    }
    for (const r of restoredRows) {
      if (hasAnyActiveFraudItem(r)) {
        initialFraudOpen[r.id] = true;
      }
      if (hasAnyActiveSalesPitchItem(r)) {
        initialPitchOpen[r.id] = true;
      }
    }

    const sessionMeta = surveillanceService.getSessionMeta(targetReq.id);
    if (sessionMeta) {
      setHeaderStoreOpenTime(sessionMeta.headerStoreOpenTime || "");
      setHeaderStoreCloseTime(sessionMeta.headerStoreCloseTime || "");
      setHeaderGeneralNotes(sessionMeta.headerGeneralNotes || "");
      setLoomisMachineUrl(sessionMeta.loomisMachineUrl || "");
      setSafeLockerUrl(sessionMeta.safeLockerUrl || "");
      setDifferenceNotes(sessionMeta.differenceNotes || "");
      setRepTimingRows(
        sessionMeta.repTimingRows.length > 0
          ? sessionMeta.repTimingRows.map(hydrateRepTimingRow)
          : [createEmptyRepTimingRow()],
      );
      setCameraUptimeRows(
        sessionMeta.cameraUptimeRows.length > 0
          ? sessionMeta.cameraUptimeRows
          : [createEmptyCameraUptimeRow()],
      );
      setIsFloorPresenceEnabled(sessionMeta.isFloorPresenceEnabled);
      setIsCameraUptimeEnabled(sessionMeta.isCameraUptimeEnabled);
    }

    setSelectedDetail(targetReq);
    setEditableRows(restoredRows);
    setSavedRowTimestamps(timestamps);
    setDirtyRowIds({});
    setExpandedRowIds(expanded);
    setFraudSectionEnabledByRow(initialFraudOpen);
    setSalesPitchSectionEnabledByRow(initialPitchOpen);
    setIsEditingReport(true);

    // Reconnect to the real backend report (if progress was already synced
    // in an earlier session on this browser) so Floor Presence / Camera
    // Uptime saves work right away instead of requiring a fresh row save.
    surveillanceService.getReportByRequestId(targetReq.id).then((dbReport) => {
      if (dbReport) setDraftReportId(dbReport.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoaded]);

  const handleOpenEditableForm = async (reqItem: SurveillanceRequest) => {
    // 0. Real DB first - progress saved from any browser/device for this
    // request, not just this browser's local storage. If it exists, it's
    // authoritative; MMKV below is only the pre-first-save fallback.
    setIsEditingReport(true);
    setLoadingAuditForm(true);
    const dbReport = await surveillanceService.getReportByRequestId(reqItem.id);
    setLoadingAuditForm(false);
    if (dbReport) {
      const restoredRows = (dbReport.rows || []).map((row) => {
        const resolvedPt = normalizePaymentTypeSelection(row.paymentType, row.cash, row.card);
        const cleanCash = sanitizePaymentInputValue(row.cash, resolvedPt === "Cash" ? row.totalTaken : "");
        const cleanCard = sanitizePaymentInputValue(row.card, resolvedPt === "Card" ? row.totalTaken : "");
        const computedTaken = computeTotalTakenFromPayments(resolvedPt, cleanCash, cleanCard);
        return hydrateAuditRowDetails({
          ...row,
          date: formatSurveillanceDate(row.date || reqItem.incidentDate),
          marketName: row.marketName?.trim() || reqItem.marketName || "",
          storeName: row.storeName?.trim() || reqItem.storeName || "",
          clientType: normalizeClientType(row.clientType, row.b, row.nb),
          paymentType: resolvedPt,
          cash: cleanCash,
          card: cleanCard,
          totalTaken: computedTaken,
          difference: calculatePaymentDifferenceDisplay(row.invoiceAmount, resolvedPt, cleanCash, cleanCard),
          attachments: row.attachments ? [...row.attachments] : [],
        });
      });
      const timestamps: Record<string, string> = {};
      const expanded: Record<string, boolean> = {};
      const initialFraudOpen: Record<string, boolean> = {};
      const initialPitchOpen: Record<string, boolean> = {};
      for (const r of restoredRows) {
        timestamps[r.id] = dbReport.submittedAt;
        expanded[r.id] = true;
        if (hasAnyActiveFraudItem(r)) initialFraudOpen[r.id] = true;
        if (hasAnyActiveSalesPitchItem(r)) initialPitchOpen[r.id] = true;
      }

      setDraftReportId(dbReport.id);
      setEditableRows(restoredRows);
      setSavedRowTimestamps(timestamps);
      setDirtyRowIds({});
      setExpandedRowIds(expanded);
      setFraudSectionEnabledByRow(initialFraudOpen);
      setSalesPitchSectionEnabledByRow(initialPitchOpen);
      const localSessionMeta = surveillanceService.getSessionMeta(reqItem.id);
      setHeaderStoreOpenTime(dbReport.storeOpenTime || "");
      setHeaderStoreCloseTime(dbReport.storeCloseTime || "");
      setHeaderGeneralNotes(dbReport.notes || "");
      setLoomisMachineUrl(
        dbReport.summaryMeta?.loomisLink || localSessionMeta?.loomisMachineUrl || "",
      );
      setSafeLockerUrl(
        dbReport.summaryMeta?.safeLockerLink || localSessionMeta?.safeLockerUrl || "",
      );
      setDifferenceNotes(
        dbReport.summaryMeta?.reasonForDifference || localSessionMeta?.differenceNotes || "",
      );
      const dbRepTimings = dbReport.repTimings || [];
      setRepTimingRows(
        dbRepTimings.length > 0
          ? dbRepTimings.map(hydrateRepTimingRow)
          : [createEmptyRepTimingRow()],
      );
      setIsFloorPresenceEnabled(dbRepTimings.length > 0);
      const dbCameraLogs = dbReport.cameraLogs || [];
      setCameraUptimeRows(
        dbCameraLogs.length > 0
          ? dbCameraLogs.map((c) => ({
              id: c.id,
              cameraName: c.cameraName || "",
              onlineTime: c.onlineTime || "",
              offlineTime: c.offlineTime || "",
            }))
          : [createEmptyCameraUptimeRow()],
      );
      setIsCameraUptimeEnabled(dbCameraLogs.length > 0);
      setIsTimingSectionDirty(false);
      setIsCameraUptimeDirty(false);
      surveillanceService.saveActiveDraftSession(reqItem.id, true);
      setIsEditingReport(true);
      toast.info(
        `Restored ${restoredRows.length} saved audit ${restoredRows.length === 1 ? "row" : "rows"} from the server.`,
      );
      return;
    }

    // 1. Check MMKV storage first for previously saved row-by-row draft entries
    const savedRecords = surveillanceService.getDraftRows(reqItem.id);
    if (savedRecords.length > 0) {
      const restoredRows = savedRecords.map((rec) => {
        const resolvedPt = normalizePaymentTypeSelection(
          rec.row.paymentType,
          rec.row.cash,
          rec.row.card,
        );
        const cleanCash = sanitizePaymentInputValue(
          rec.row.cash,
          resolvedPt === "Cash" ? rec.row.totalTaken : "",
        );
        const cleanCard = sanitizePaymentInputValue(
          rec.row.card,
          resolvedPt === "Card" ? rec.row.totalTaken : "",
        );
        const computedTaken = computeTotalTakenFromPayments(resolvedPt, cleanCash, cleanCard);
        return hydrateAuditRowDetails({
          ...rec.row,
          date: formatSurveillanceDate(rec.row.date || reqItem.incidentDate),
          marketName: rec.row.marketName?.trim() || reqItem.marketName || "",
          storeName: rec.row.storeName?.trim() || reqItem.storeName || "",
          clientType: normalizeClientType(rec.row.clientType, rec.row.b, rec.row.nb),
          paymentType: resolvedPt,
          cash: cleanCash,
          card: cleanCard,
          totalTaken: computedTaken,
          difference: calculatePaymentDifferenceDisplay(
            rec.row.invoiceAmount,
            resolvedPt,
            cleanCash,
            cleanCard,
          ),
          attachments: rec.row.attachments ? [...rec.row.attachments] : [],
        });
      });
      const timestamps: Record<string, string> = {};
      const expanded: Record<string, boolean> = {};
      const initialFraudOpen: Record<string, boolean> = {};
      const initialPitchOpen: Record<string, boolean> = {};
      for (const rec of savedRecords) {
        timestamps[rec.row.id] = rec.savedAt;
        expanded[rec.row.id] = true;
      }
      for (const r of restoredRows) {
        if (hasAnyActiveFraudItem(r)) {
          initialFraudOpen[r.id] = true;
        }
        if (hasAnyActiveSalesPitchItem(r)) {
          initialPitchOpen[r.id] = true;
        }
      }

      const sessionMeta = surveillanceService.getSessionMeta(reqItem.id);
      if (sessionMeta) {
        setHeaderStoreOpenTime(sessionMeta.headerStoreOpenTime || "");
        setHeaderStoreCloseTime(sessionMeta.headerStoreCloseTime || "");
        setHeaderGeneralNotes(sessionMeta.headerGeneralNotes || "");
        setLoomisMachineUrl(sessionMeta.loomisMachineUrl || "");
        setSafeLockerUrl(sessionMeta.safeLockerUrl || "");
        setDifferenceNotes(sessionMeta.differenceNotes || "");
        setRepTimingRows(
          sessionMeta.repTimingRows.length > 0
            ? sessionMeta.repTimingRows.map(hydrateRepTimingRow)
            : [createEmptyRepTimingRow()],
        );
        setCameraUptimeRows(
          sessionMeta.cameraUptimeRows.length > 0
            ? sessionMeta.cameraUptimeRows
            : [createEmptyCameraUptimeRow()],
        );
        setIsFloorPresenceEnabled(sessionMeta.isFloorPresenceEnabled);
        setIsCameraUptimeEnabled(sessionMeta.isCameraUptimeEnabled);
      } else {
        setHeaderStoreOpenTime("");
        setHeaderStoreCloseTime("");
        setHeaderGeneralNotes("");
        setLoomisMachineUrl("");
        setSafeLockerUrl("");
        setDifferenceNotes("");
        setRepTimingRows([createEmptyRepTimingRow()]);
        setCameraUptimeRows([createEmptyCameraUptimeRow()]);
        setIsFloorPresenceEnabled(false);
        setIsCameraUptimeEnabled(false);
      }

      setDraftReportId(undefined);
      setEditableRows(restoredRows);
      setSavedRowTimestamps(timestamps);
      setDirtyRowIds({});
      setExpandedRowIds(expanded);
      setFraudSectionEnabledByRow(initialFraudOpen);
      setSalesPitchSectionEnabledByRow(initialPitchOpen);
      surveillanceService.saveActiveDraftSession(reqItem.id, true);
      setIsEditingReport(true);
      toast.info(
        `Restored ${restoredRows.length} saved audit ${restoredRows.length === 1 ? "row" : "rows"} from local storage.`,
      );
      return;
    }

    // 2. Otherwise initialize from a saved session draft (header/timing/camera
    // saved before any audit row was added), an existing report, or blank.
    // The reports list only carries header fields now (rows/timings/camera
    // logs/attachments are fetched on demand), so when a linked report id is
    // known but getReportByRequestId above came back empty, fetch that one
    // report's full detail directly instead of reading it off the list.
    const existingReport = reqItem.linkedReportId
      ? await surveillanceService.getReport(reqItem.linkedReportId).catch(() => undefined)
      : undefined;
    const sessionMeta = surveillanceService.getSessionMeta(reqItem.id);

    const initialDate = formatSurveillanceDate(reqItem.incidentDate);

    setSavedRowTimestamps({});
    setDirtyRowIds({});
    setIsTimingSectionDirty(false);
    setIsCameraUptimeDirty(false);
    setFraudSectionEnabledByRow({});
    setSalesPitchSectionEnabledByRow({});

    if (sessionMeta) {
      setHeaderStoreOpenTime(sessionMeta.headerStoreOpenTime || "");
      setHeaderStoreCloseTime(sessionMeta.headerStoreCloseTime || "");
      setHeaderGeneralNotes(sessionMeta.headerGeneralNotes || "");
      setLoomisMachineUrl(sessionMeta.loomisMachineUrl || "");
      setSafeLockerUrl(sessionMeta.safeLockerUrl || "");
      setDifferenceNotes(sessionMeta.differenceNotes || "");
      setRepTimingRows(
        sessionMeta.repTimingRows.length > 0
          ? sessionMeta.repTimingRows.map(hydrateRepTimingRow)
          : [createEmptyRepTimingRow()],
      );
      setCameraUptimeRows(
        sessionMeta.cameraUptimeRows.length > 0
          ? sessionMeta.cameraUptimeRows
          : [createEmptyCameraUptimeRow()],
      );
      setIsFloorPresenceEnabled(sessionMeta.isFloorPresenceEnabled);
      setIsCameraUptimeEnabled(sessionMeta.isCameraUptimeEnabled);
    } else {
      setIsFloorPresenceEnabled(false);
      setIsCameraUptimeEnabled(false);
    }

    if (!sessionMeta && existingReport) {
      setHeaderStoreOpenTime(existingReport.cashTime || existingReport.time || "");
      setHeaderStoreCloseTime(existingReport.timeReturned || "");
      setHeaderGeneralNotes(existingReport.notes || "");
      setLoomisMachineUrl(existingReport.summaryMeta?.loomisLink || "");
      setSafeLockerUrl(existingReport.summaryMeta?.safeLockerLink || "");
      setDifferenceNotes(existingReport.summaryMeta?.reasonForDifference || "");
      if (existingReport.repTimings && existingReport.repTimings.length > 0) {
        setRepTimingRows(existingReport.repTimings.map(hydrateRepTimingRow));
      } else if (
        existingReport.nameOfRepLeaving ||
        existingReport.timeLeft ||
        existingReport.backRoomTimeIn ||
        existingReport.backRoomTimeOut
      ) {
        setRepTimingRows([
          hydrateRepTimingRow({
            id: `rep-timing-${Date.now()}`,
            repName: existingReport.nameOfRepLeaving?.trim() || "",
            timeLeft: existingReport.timeLeft || "",
            timeReturned: existingReport.timeReturned || "",
            backRoomTimeIn: existingReport.backRoomTimeIn || "",
            backRoomTimeOut: existingReport.backRoomTimeOut || "",
          }),
        ]);
      } else {
        setRepTimingRows([createEmptyRepTimingRow()]);
      }
      setCameraUptimeRows([createEmptyCameraUptimeRow()]);
    } else if (!sessionMeta) {
      setHeaderStoreOpenTime("");
      setHeaderStoreCloseTime("");
      setHeaderGeneralNotes("");
      setLoomisMachineUrl("");
      setSafeLockerUrl("");
      setDifferenceNotes("");
      setRepTimingRows([createEmptyRepTimingRow()]);
      setCameraUptimeRows([createEmptyCameraUptimeRow()]);
    }

    if (existingReport && existingReport.rows && existingReport.rows.length > 0) {
      const cloned = existingReport.rows.map((r, idx) => {
        const resolvedPt = normalizePaymentTypeSelection(r.paymentType, r.cash, r.card);
        const cleanCash = sanitizePaymentInputValue(
          r.cash,
          resolvedPt === "Cash" ? r.totalTaken : "",
        );
        const cleanCard = sanitizePaymentInputValue(
          r.card,
          resolvedPt === "Card" ? r.totalTaken : "",
        );
        const computedTaken = computeTotalTakenFromPayments(resolvedPt, cleanCash, cleanCard);
        return hydrateAuditRowDetails(
          {
            ...r,
            date: formatSurveillanceDate(r.date || initialDate),
            marketName: r.marketName?.trim() || reqItem.marketName || "",
            storeName: r.storeName?.trim() || reqItem.storeName || "",
            clientType: normalizeClientType(r.clientType, r.b, r.nb),
            paymentType: resolvedPt,
            cash: cleanCash,
            card: cleanCard,
            totalTaken: computedTaken,
            difference: calculatePaymentDifferenceDisplay(
              r.invoiceAmount,
              resolvedPt,
              cleanCash,
              cleanCard,
            ),
            attachments: r.attachments ? [...r.attachments] : [],
          },
          idx === 0 ? existingReport : undefined,
        );
      });
      const initialFraudOpen: Record<string, boolean> = {};
      const initialPitchOpen: Record<string, boolean> = {};
      for (const r of cloned) {
        if (hasAnyActiveFraudItem(r)) {
          initialFraudOpen[r.id] = true;
        }
        if (hasAnyActiveSalesPitchItem(r)) {
          initialPitchOpen[r.id] = true;
        }
      }
      setFraudSectionEnabledByRow(initialFraudOpen);
      setSalesPitchSectionEnabledByRow(initialPitchOpen);
      setEditableRows(cloned);
      setExpandedRowIds({ [cloned[0].id]: true });
    } else if (existingReport) {
      const fallbackRaw = buildFallbackRowFromReport(existingReport, reqItem.marketName);
      const resolvedPt = normalizePaymentTypeSelection(
        fallbackRaw.paymentType,
        fallbackRaw.cash,
        fallbackRaw.card,
      );
      const cleanCash = sanitizePaymentInputValue(
        fallbackRaw.cash,
        resolvedPt === "Cash" ? fallbackRaw.totalTaken : "",
      );
      const cleanCard = sanitizePaymentInputValue(
        fallbackRaw.card,
        resolvedPt === "Card" ? fallbackRaw.totalTaken : "",
      );
      const fallbackRow = hydrateAuditRowDetails(
        {
          ...fallbackRaw,
          paymentType: resolvedPt,
          cash: cleanCash,
          card: cleanCard,
          totalTaken: computeTotalTakenFromPayments(resolvedPt, cleanCash, cleanCard),
          difference: calculatePaymentDifferenceDisplay(
            fallbackRaw.invoiceAmount,
            resolvedPt,
            cleanCash,
            cleanCard,
          ),
        },
        existingReport,
      );
      if (hasAnyActiveFraudItem(fallbackRow)) {
        setFraudSectionEnabledByRow({ [fallbackRow.id]: true });
      }
      if (hasAnyActiveSalesPitchItem(fallbackRow)) {
        setSalesPitchSectionEnabledByRow({ [fallbackRow.id]: true });
      }
      setEditableRows([fallbackRow]);
      setExpandedRowIds({ [fallbackRow.id]: true });
    } else {
      // By default start with 0 open rows
      setEditableRows([]);
      setExpandedRowIds({});
    }

    // Reconnect to the real backend report when this fallback found one
    // (existingReport, fetched by reqItem.linkedReportId) - otherwise the UI
    // would be showing rows that came straight from that report while
    // believing no report exists yet. Left as unconditionally undefined here,
    // a later "Save"/"Delete" on one of those restored rows would either
    // create a second, orphaned report row for this request (via
    // SaveReportProgressAsync's find-or-create) or send a delete against the
    // wrong report id - producing "Audit row not found" even though the row
    // is still sitting in the DB under the report this screen just read it from.
    setDraftReportId(existingReport?.id);
    surveillanceService.saveActiveDraftSession(reqItem.id, true);
    setIsEditingReport(true);
  };

  const handleCloseEditableForm = () => {
    surveillanceService.clearActiveDraftSession();
    setDraftReportId(undefined);
    setIsEditingReport(false);
  };

  // Single save action for every audit row at once - replaces the old
  // per-row Save button, which was confusing when there were several rows
  // (easy to think a row was saved when only a different one had been).
  const handleSaveAllAuditRows = async (requestId: string) => {
    if (editableRows.length === 0) {
      toast.error("Add at least one audit row before saving.");
      return;
    }

    const rowCount = editableRows.length;
    setBlockingMessage(`Saving ${rowCount} audit ${rowCount === 1 ? "row" : "rows"}...`);
    const reqItem = requests.find((r) => r.id === requestId);
    let syncFailures = 0;

    for (let i = 0; i < editableRows.length; i++) {
      const row = editableRows[i];
      const savedRecord = surveillanceService.saveDraftRow(requestId, row, i);
      setSavedRowTimestamps((prev) => ({ ...prev, [row.id]: savedRecord.savedAt }));
      setDirtyRowIds((prev) => ({ ...prev, [row.id]: false }));

      try {
        const saved = await surveillanceService.saveReportProgress({
          requestId,
          date: formatSurveillanceDate(reqItem?.incidentDate || ""),
          marketName: reqItem?.marketName,
          storeName: reqItem?.storeName,
          storeOpenTime: headerStoreOpenTime || undefined,
          storeCloseTime: headerStoreCloseTime || undefined,
          notes: headerGeneralNotes || undefined,
          summaryMeta:
            loomisMachineUrl.trim() || safeLockerUrl.trim() || differenceNotes.trim()
              ? {
                  loomisMachineVisible: loomisMachineUrl.trim() ? "Yes" : undefined,
                  loomisLink: loomisMachineUrl.trim() || undefined,
                  safeLockerVisible: safeLockerUrl.trim() ? "Yes" : undefined,
                  safeLockerLink: safeLockerUrl.trim() || undefined,
                  reasonForDifference: differenceNotes.trim() || undefined,
                }
              : undefined,
          row,
        });
        setDraftReportId(saved.id);
      } catch {
        syncFailures += 1;
      }
    }

    surveillanceService.saveActiveDraftSession(requestId, true);
    setBlockingMessage(null);

    if (syncFailures > 0) {
      toast.error(
        `${syncFailures} of ${rowCount} row${rowCount === 1 ? "" : "s"} saved locally but failed to sync to the server.`,
      );
    } else {
      toast.success(`${rowCount} audit ${rowCount === 1 ? "row" : "rows"} saved.`);
    }
  };

  const handleUpdateRowField = <K extends keyof SurveillanceAuditRow>(
    rowId: string,
    field: K,
    value: SurveillanceAuditRow[K],
  ) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;

        const updated: SurveillanceAuditRow = { ...row, [field]: value };

        // Keep nb / b synchronized with Client Type dropdown
        if (field === "clientType") {
          const ct = String(value || "");
          updated.b = ct === "Buyer" || ct === "Billable" ? "B" : "";
          updated.nb = ct === "Non-Buyer" || ct === "Non Billable" ? "NB" : "";
        }

        // Keep card / cash / totalTaken / difference synchronized with Payment Type & payment inputs
        if (field === "paymentType") {
          const pt = normalizePaymentTypeSelection(String(value || "Cash"));
          updated.paymentType = pt;
          if (pt === "Card") {
            updated.cash = "";
          } else if (pt === "Cash") {
            updated.card = "";
          }
        }

        if (
          field === "invoiceAmount" ||
          field === "paymentType" ||
          field === "cash" ||
          field === "card"
        ) {
          const activePt = normalizePaymentTypeSelection(
            updated.paymentType,
            updated.cash,
            updated.card,
          );
          updated.paymentType = activePt;
          updated.totalTaken = computeTotalTakenFromPayments(
            activePt,
            updated.cash,
            updated.card,
          );
          updated.difference = calculatePaymentDifferenceDisplay(
            updated.invoiceAmount,
            activePt,
            updated.cash,
            updated.card,
          );
        }

        if (field === "pitchQuality") {
          const normalizedPq = normalizePitchQualitySelectValue(String(value || ""));
          updated.pitchQuality = normalizedPq;
          if (normalizedPq !== "Average" && normalizedPq !== "Poor") {
            updated.pitchNotes = "";
          }
        }

        return updated;
      }),
    );
  };

  const handleToggleFraudCheckbox = (
    rowId: string,
    fieldKey: FraudCheckboxFieldKey,
    detailKey: `${FraudCheckboxFieldKey}Details`,
    checked: boolean,
  ) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          [fieldKey]: checked ? "YES" : "",
          [detailKey]: checked ? row[detailKey] || "" : "",
        };
      }),
    );
  };

  // Same idea as handleToggleFraudCheckbox, but for a fraud-check type a
  // Surveillance Manager added through "Manage Value Lists" instead of one
  // of the fixed 11 columns - stored in row.dynamicFraudFlags (an array)
  // rather than a dedicated pair of fields.
  const handleToggleDynamicFraudFlag = (rowId: string, type: string, checked: boolean) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const existing = row.dynamicFraudFlags || [];
        const rest = existing.filter((f) => f.type !== type);
        const next = checked
          ? [...rest, { type, value: "YES", notes: existing.find((f) => f.type === type)?.notes || "" }]
          : rest;
        return { ...row, dynamicFraudFlags: next };
      }),
    );
  };

  const handleUpdateDynamicFraudFlagNotes = (rowId: string, type: string, notes: string) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const existing = row.dynamicFraudFlags || [];
        return {
          ...row,
          dynamicFraudFlags: existing.map((f) => (f.type === type ? { ...f, notes } : f)),
        };
      }),
    );
  };

  // Adds a fresh audit row
  const handleAddAuditRow = (storeName: string, marketName: string, defaultDate?: string) => {
    const nextRow = createEmptyAuditRow(storeName, marketName, defaultDate);
    setEditableRows((prev) => [...prev, nextRow]);
    setExpandedRowIds((prev) => ({ ...prev, [nextRow.id]: true }));
    setFraudSectionEnabledByRow((prev) => ({ ...prev, [nextRow.id]: false }));
    setSalesPitchSectionEnabledByRow((prev) => ({ ...prev, [nextRow.id]: false }));
  };

  const handleAddAdditionalInvoice = (rowId: string) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              additionalInvoices: [
                ...(row.additionalInvoices || []),
                createEmptyAdditionalInvoice(),
              ],
            }
          : row,
      ),
    );
  };

  const handleRemoveAdditionalInvoice = (rowId: string, addInvId: string) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              additionalInvoices: (row.additionalInvoices || []).filter(
                (item) => item.id !== addInvId,
              ),
            }
          : row,
      ),
    );
  };

  const handleUpdateAdditionalInvoiceField = <K extends keyof SurveillanceAdditionalInvoice>(
    rowId: string,
    addInvId: string,
    field: K,
    value: SurveillanceAdditionalInvoice[K],
  ) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextList = (row.additionalInvoices || []).map((item) => {
          if (item.id !== addInvId) return item;
          const updated: SurveillanceAdditionalInvoice = { ...item, [field]: value };
          if (field === "paymentType") {
            const pt = normalizePaymentTypeSelection(String(value || "Cash"));
            updated.paymentType = pt;
            if (pt === "Card") {
              updated.cash = "";
            } else if (pt === "Cash") {
              updated.card = "";
            }
          }
          if (
            field === "invoiceAmount" ||
            field === "paymentType" ||
            field === "cash" ||
            field === "card"
          ) {
            const activePt = normalizePaymentTypeSelection(
              updated.paymentType,
              updated.cash,
              updated.card,
            );
            updated.paymentType = activePt;
            updated.totalTaken = computeTotalTakenFromPayments(
              activePt,
              updated.cash,
              updated.card,
            );
            updated.difference = calculatePaymentDifferenceDisplay(
              updated.invoiceAmount,
              activePt,
              updated.cash,
              updated.card,
            );
          }
          return updated;
        });
        return { ...row, additionalInvoices: nextList };
      }),
    );
  };

  const handleRemoveAuditRow = async (requestId: string, rowId: string) => {
    surveillanceService.removeDraftRow(requestId, rowId);
    setEditableRows((prev) => prev.filter((r) => r.id !== rowId));
    setSavedRowTimestamps((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    setDirtyRowIds((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    setFraudSectionEnabledByRow((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    setSalesPitchSectionEnabledByRow((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });

    // The row may already be synced to the real backend report (via "Save
    // All Audit Rows") - without deleting it there too, it would still be in
    // the DB and reappear the next time this audit is resumed.
    if (draftReportId) {
      try {
        await surveillanceService.deleteAuditRow(draftReportId, rowId);
      } catch (error) {
        toast.error(`Row removed locally, but failed to delete on the server: ${(error as Error).message}`);
      }
    }
  };

  const handleAddRepTimingRow = () => {
    setIsTimingSectionDirty(true);
    setIsTimingSectionSaved(false);
    setRepTimingRows((prev) => [...prev, createEmptyRepTimingRow()]);
  };

  const handleRemoveRepTimingRow = (id: string) => {
    setIsTimingSectionDirty(true);
    setIsTimingSectionSaved(false);
    if (repTimingRows.length <= 1) {
      setRepTimingRows([createEmptyRepTimingRow()]);
      return;
    }
    setRepTimingRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateRepTimingField = <
    K extends "repName" | "timingType" | "timeIn" | "timeOut" | "totalTime",
  >(
    id: string,
    field: K,
    value: RepTimingRow[K],
  ) => {
    setIsTimingSectionDirty(true);
    setIsTimingSectionSaved(false);
    setRepTimingRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextBase = { ...r, [field]: value };
        if (field === "timeIn" && (!value || !String(value).trim())) {
          nextBase.timeOut = "";
        }
        return syncRepTimingDerivedFields(nextBase);
      }),
    );
  };

  const handleSaveAllRepTimings = async () => {
    for (let i = 0; i < repTimingRows.length; i++) {
      const row = repTimingRows[i];
      const rowNum = i + 1;
      const hasAnyTime = [row.timeIn, row.timeOut].some((t) => t && t.trim());
      const hasRepName = Boolean(row.repName && row.repName.trim());

      if (hasAnyTime && !hasRepName) {
        toast.error(`Please select "Name of Rep Leaving" for Timing Row #${rowNum}.`);
        return;
      }
      if (hasRepName && !hasAnyTime) {
        toast.error(`Please select Time In or Time Out for Timing Row #${rowNum}.`);
        return;
      }
      if (isTimingEndBeforeStart(row.timeIn, row.timeOut)) {
        const labels = getRepTimingLabels(row.timingType);
        toast.error(
          `${labels.end} cannot be earlier than ${labels.start} for Timing Row #${rowNum}.`,
        );
        return;
      }
    }

    if (!headerStoreOpenTime.trim()) {
      toast.error("Please enter Store Open Time before saving Floor Presence & Rep Timings.");
      return;
    }
    if (!draftReportId) {
      toast.error("Please save at least one audit row before saving Floor Presence & Rep Timings.");
      return;
    }

    setBlockingMessage("Saving Floor Presence & Rep Timings...");
    try {
      await surveillanceService.saveRepTimings(draftReportId, repTimingRows);
      setIsTimingSectionDirty(false);
      setIsTimingSectionSaved(true);
      toast.success("Floor Presence & Rep Timings saved successfully.");
    } catch (error) {
      toast.error(`Failed to save Floor Presence & Rep Timings: ${(error as Error).message}`);
    } finally {
      setBlockingMessage(null);
    }
  };

  const handleAddCameraUptimeRow = () => {
    setIsCameraUptimeDirty(true);
    setIsCameraUptimeSaved(false);
    setCameraUptimeRows((prev) => [...prev, createEmptyCameraUptimeRow()]);
  };

  const handleRemoveCameraUptimeRow = (id: string) => {
    setIsCameraUptimeDirty(true);
    setIsCameraUptimeSaved(false);
    if (cameraUptimeRows.length <= 1) {
      setCameraUptimeRows([createEmptyCameraUptimeRow()]);
      return;
    }
    setCameraUptimeRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateCameraUptimeField = <K extends keyof CameraUptimeRow>(
    id: string,
    field: K,
    value: CameraUptimeRow[K],
  ) => {
    setIsCameraUptimeDirty(true);
    setIsCameraUptimeSaved(false);
    setCameraUptimeRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };

  const handleSaveAllCameraUptimeLogs = async () => {
    for (let i = 0; i < cameraUptimeRows.length; i++) {
      const row = cameraUptimeRows[i];
      const rowNum = i + 1;
      const hasCameraName = Boolean(row.cameraName && row.cameraName.trim());
      const hasAnyTime = [row.onlineTime, row.offlineTime].some((t) => t && t.trim());

      if (hasAnyTime && !hasCameraName) {
        toast.error(`Please enter a Camera Name for Camera Uptime Row #${rowNum}.`);
        return;
      }
      if (hasCameraName && !hasAnyTime) {
        toast.error(
          `Please select Online Time or Offline Time for Camera Uptime Row #${rowNum}.`,
        );
        return;
      }
    }

    if (!headerStoreOpenTime.trim()) {
      toast.error("Please enter Store Open Time before saving Camera Uptime Logs.");
      return;
    }
    if (!draftReportId) {
      toast.error("Please save at least one audit row before saving Camera Uptime Logs.");
      return;
    }

    setBlockingMessage("Saving Camera Uptime Logs...");
    try {
      await surveillanceService.saveCameraLogs(draftReportId, cameraUptimeRows);
      setIsCameraUptimeDirty(false);
      setIsCameraUptimeSaved(true);
      toast.success("Camera Uptime Logs saved successfully.");
    } catch (error) {
      toast.error(`Failed to save Camera Uptime Logs: ${(error as Error).message}`);
    } finally {
      setBlockingMessage(null);
    }
  };

  const toggleRowExpanded = (rowId: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [rowId]: !prev[rowId] }));
  };

  const handleRowAttachmentUpload = (rowId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const uploaded: SurveillanceAttachment[] = Array.from(files).map((f) => ({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: f.name,
      size: f.size,
      type: f.type,
    }));

    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) =>
        row.id === rowId ? { ...row, attachments: [...(row.attachments || []), ...uploaded] } : row,
      ),
    );
    e.target.value = "";
  };

  const handleRemoveRowAttachment = (rowId: string, attId: string) => {
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
    setEditableRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              attachments: (row.attachments || []).filter((a) => a.id !== attId),
            }
          : row,
      ),
    );
  };

  // Shared by the primary row and every additional invoice under it - once an
  // Invoice Number is entered, BDI Time / Payment Type's Cash-or-Card amount /
  // Invoice Amount / Receipt all become mandatory for that invoice.
  const validateInvoiceConditionalFields = (
    invoice: { invoice: string; bdiTime: string; invoiceAmount: string; receipt: string; paymentType?: string; cash?: string; card?: string },
    label: string,
  ): string | null => {
    if (!(invoice.invoice || "").trim()) return null;
    if (!(invoice.bdiTime || "").trim()) return `BDI Time is required for ${label} since an Invoice Number was entered.`;
    if (!(invoice.invoiceAmount || "").trim()) return `Invoice Amount is required for ${label} since an Invoice Number was entered.`;
    if (!(invoice.paymentType || "").trim()) return `Payment Type is required for ${label} since an Invoice Number was entered.`;
    const pt = normalizePaymentTypeSelection(invoice.paymentType, invoice.cash, invoice.card);
    if ((pt === "Cash" || pt === "Mix Payment") && !(invoice.cash || "").trim()) {
      return `Cash Payment is required for ${label} since an Invoice Number was entered.`;
    }
    if ((pt === "Card" || pt === "Mix Payment") && !(invoice.card || "").trim()) {
      return `Card Payment is required for ${label} since an Invoice Number was entered.`;
    }
    const receiptVal = (invoice.receipt || "").trim();
    if (!receiptVal || receiptVal === "__empty__") {
      return `Receipt is required for ${label} since an Invoice Number was entered.`;
    }
    return null;
  };

  const validateRequiredAuditRows = (): boolean => {
    if (editableRows.length === 0) {
      toast.error("Please add at least one audit row before submitting.");
      return false;
    }

    for (let i = 0; i < editableRows.length; i++) {
      const r = editableRows[i];
      const rowNum = i + 1;
      if (!r.date || !r.date.trim()) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Surveillance Date is required for Row #${rowNum}.`);
        return false;
      }
      if (!r.marketName || !r.marketName.trim()) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Market is required for Row #${rowNum}.`);
        return false;
      }
      if (!r.storeName || !r.storeName.trim()) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Store Name is required for Row #${rowNum}.`);
        return false;
      }
      const effectiveSalesRep = (r.salesRep || "").trim();
      if (!effectiveSalesRep) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Please select a Rep Name for Row #${rowNum} before submitting.`);
        return false;
      }
      if (!r.transType || !r.transType.trim()) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Please select a Transaction Type for Row #${rowNum} before submitting.`);
        return false;
      }
      if (!r.time || !r.time.trim()) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Customer Entrance Time is required for Row #${rowNum}.`);
        return false;
      }
      const effectiveClientType = normalizeClientType(r.clientType, r.b, r.nb);
      if (!effectiveClientType) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(`Please select a Client Type for Row #${rowNum} before submitting.`);
        return false;
      }

      const primaryInvoiceError = validateInvoiceConditionalFields(r, `Row #${rowNum}`);
      if (primaryInvoiceError) {
        setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
        toast.error(primaryInvoiceError);
        return false;
      }

      if (r.additionalInvoices && r.additionalInvoices.length > 0) {
        for (let j = 0; j < r.additionalInvoices.length; j++) {
          const addInv = r.additionalInvoices[j];
          if (!addInv.transType || !addInv.transType.trim()) {
            setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
            toast.error(
              `Please select a Transaction Type for Additional Invoice #${j + 2} in Row #${rowNum}.`,
            );
            return false;
          }
          const addInvError = validateInvoiceConditionalFields(
            addInv,
            `Additional Invoice #${j + 2} in Row #${rowNum}`,
          );
          if (addInvError) {
            setExpandedRowIds((prev) => ({ ...prev, [r.id]: true }));
            toast.error(addInvError);
            return false;
          }
        }
      }
    }

    if (isDifferenceNotesRequired && !differenceNotes.trim()) {
      toast.error(
        "Difference Notes is required when the total difference across all rows exceeds +/- $5.",
      );
      return false;
    }

    return true;
  };

  const handleRequestSubmitConfirmation = () => {
    if (!validateRequiredAuditRows()) return;
    setConfirmSubmitOpen(true);
  };

  const handleSubmitEditableReport = async (reqItem: SurveillanceRequest) => {
    if (!validateRequiredAuditRows()) return;

    setConfirmSubmitOpen(false);
    setIsSubmitting(true);
    setBlockingMessage("Submitting surveillance audit report...");

    const primaryRow = editableRows[0];

    const resolveYesNoValue = (val: string | undefined): string => {
      const trimmed = (val || "").trim();
      if (trimmed === "Custom" || trimmed === "Other") return "Custom";
      return trimmed.toUpperCase() === "YES" ? "Yes" : "No";
    };

    const resolveCustomDetailValue = (
      row: SurveillanceAuditRow,
      fieldKey: CustomDetailFieldKey,
      rawSelection: string | undefined,
    ): string => {
      const isCustom =
        fieldKey === "transType"
          ? hasCustomInTransType(rawSelection)
          : (rawSelection || "").trim() === "Custom" || (rawSelection || "").trim() === "Other";
      return isCustom ? getRowCustomDetail(row, fieldKey).trim() : "";
    };

    const normalizeTransTypeString = (raw: string | undefined): string => {
      return (raw || "")
        .split(/\s*\/\s*/)
        .map((s) => (s.trim() === "Other" ? "Custom" : s.trim()))
        .filter(Boolean)
        .join(" / ");
    };

    const serializeAuditRowWithGroup = (
      r: SurveillanceAuditRow,
      groupId?: string,
    ): SurveillanceAuditRow => {
      const normalizedClientType = normalizeClientType(r.clientType, r.b, r.nb);
      const normalizedPaymentType = normalizePaymentTypeSelection(r.paymentType, r.cash, r.card);
      const computedTaken = computeTotalTakenFromPayments(normalizedPaymentType, r.cash, r.card);
      const normOpt = (v?: string) => normalizeCustomOption(v);
      const fraudEnabled = Boolean(fraudSectionEnabledByRow[r.id]);
      // Sales Pitch & Bundle Verification applies to customers with or
      // without an Invoice Number.
      const pitchEnabled = Boolean(salesPitchSectionEnabledByRow[r.id]);
      const resolvedSalesRep = (r.salesRep || "").trim();

      const resolveFraudFlag = (key: FraudCheckboxFieldKey): string =>
        fraudEnabled && (r[key] || "").trim().toUpperCase() === "YES" ? "YES" : "";

      const resolveFraudNotes = (
        key: FraudCheckboxFieldKey,
        detailKey: `${FraudCheckboxFieldKey}Details`,
      ): string =>
        fraudEnabled && (r[key] || "").trim().toUpperCase() === "YES"
          ? (r[detailKey] || "").trim()
          : "";


      return {
        id: r.id,
        customerGroupId: groupId || r.customerGroupId,
        date: formatSurveillanceDate(r.date || reqItem.incidentDate),
        marketName: (r.marketName || reqItem.marketName || "").trim(),
        storeName: (r.storeName || reqItem.storeName || "").trim(),
        invoice: r.invoice,
        cashTime: r.cashTime,
        time: r.time,
        bdiTime: r.bdiTime,
        salesRep: resolvedSalesRep,
        transType: normalizeTransTypeString(r.transType),
        transTypeDetails: resolveCustomDetailValue(r, "transType", r.transType),
        deviceQuantity: hasDeviceTypeSelected(r.transType) ? (r.deviceQuantity || "").trim() : "",
        clientType: normalizedClientType,
        clientTypeDetails: resolveCustomDetailValue(r, "clientType", normalizedClientType),
        nb: r.nb,
        b: r.b,
        invoiceAmount: r.invoiceAmount,
        totalTaken: computedTaken,
        paymentType: normalizedPaymentType,
        cash: normalizedPaymentType === "Card" ? "" : r.cash,
        card: normalizedPaymentType === "Cash" ? "" : r.card,
        difference: calculatePaymentDifferenceDisplay(
          r.invoiceAmount,
          normalizedPaymentType,
          r.cash,
          r.card,
        ),
        refundInvoice: r.refundInvoice,
        receipt: normOpt(r.receipt),
        receiptDetails: resolveCustomDetailValue(r, "receipt", r.receipt),
        splitPayments: normalizedPaymentType === "Mix Payment" ? "YES" : "NO",
        fraudTransactions: resolveFraudFlag("fraudTransactions"),
        fraudTransactionsDetails: resolveFraudNotes(
          "fraudTransactions",
          "fraudTransactionsDetails",
        ),
        missOpportunity: resolveFraudFlag("missOpportunity"),
        missOpportunityDetails: resolveFraudNotes("missOpportunity", "missOpportunityDetails"),
        paymentFraud: resolveFraudFlag("paymentFraud"),
        paymentFraudDetails: resolveFraudNotes("paymentFraud", "paymentFraudDetails"),
        aalSwap: resolveFraudFlag("aalSwap"),
        aalSwapDetails: resolveFraudNotes("aalSwap", "aalSwapDetails"),
        mim: resolveFraudFlag("mim"),
        mimDetails: resolveFraudNotes("mim", "mimDetails"),
        onlineRejectedPayment: resolveFraudFlag("onlineRejectedPayment"),
        onlineRejectedPaymentDetails: resolveFraudNotes(
          "onlineRejectedPayment",
          "onlineRejectedPaymentDetails",
        ),
        notes: (r.notes || "").trim(),
        pitchNb:
          pitchEnabled && normalizePitchQualitySelectValue(r.pitchQuality) ? "YES" : "",
        pitchNbDetails: "",
        pitchNotes:
          pitchEnabled &&
          (normalizePitchQualitySelectValue(r.pitchQuality) === "Average" ||
            normalizePitchQualitySelectValue(r.pitchQuality) === "Poor")
            ? r.pitchNotes
            : "",
        pitchQuality: pitchEnabled ? normalizePitchQualitySelectValue(r.pitchQuality) : "",
        pitchQualityDetails: pitchEnabled
          ? resolveCustomDetailValue(r, "pitchQuality", r.pitchQuality)
          : "",
        showingPhone: pitchEnabled ? normOpt(r.showingPhone) : "",
        showingPhoneDetails: pitchEnabled
          ? resolveCustomDetailValue(r, "showingPhone", r.showingPhone)
          : "",
        accOffered: pitchEnabled ? normOpt(r.accOffered) : "",
        accOfferedDetails: pitchEnabled
          ? resolveCustomDetailValue(r, "accOffered", r.accOffered)
          : "",
        maximize: pitchEnabled ? normOpt(r.maximize) : "",
        maximizeDetails: pitchEnabled ? resolveCustomDetailValue(r, "maximize", r.maximize) : "",
        flipping: resolveFraudFlag("flipping"),
        flippingDetails: resolveFraudNotes("flipping", "flippingDetails"),
        bundleNb: pitchEnabled ? r.bundleNb : "",
        bundleStartB: pitchEnabled ? r.bundleStartB : "",
        bundleEndB: pitchEnabled ? r.bundleEndB : "",
        bundleAccGiven: pitchEnabled ? normOpt(r.bundleAccGiven) : "",
        bundleAccGivenDetails: pitchEnabled
          ? resolveCustomDetailValue(r, "bundleAccGiven", r.bundleAccGiven)
          : "",
        portIn: resolveFraudFlag("portIn"),
        portInDetails: resolveFraudNotes("portIn", "portInDetails"),
        nonUp: resolveFraudFlag("nonUp"),
        nonUpDetails: resolveFraudNotes("nonUp", "nonUpDetails"),
        smartPayMentioned: resolveFraudFlag("smartPayMentioned"),
        smartPayMentionedDetails: resolveFraudNotes(
          "smartPayMentioned",
          "smartPayMentionedDetails",
        ),
        aalBillSame: resolveFraudFlag("aalBillSame"),
        aalBillSameDetails: resolveFraudNotes("aalBillSame", "aalBillSameDetails"),
        nameOfRepLeaving: isFloorPresenceEnabled
          ? repTimingRows[0]?.repName || r.nameOfRepLeaving
          : "",
        timeLeft: isFloorPresenceEnabled ? repTimingRows[0]?.timeLeft || r.timeLeft : "",
        timeReturned: isFloorPresenceEnabled
          ? repTimingRows[0]?.timeReturned || r.timeReturned
          : "",
        backRoomTimeIn: isFloorPresenceEnabled
          ? repTimingRows[0]?.backRoomTimeIn || r.backRoomTimeIn
          : "",
        backRoomTimeOut: isFloorPresenceEnabled
          ? repTimingRows[0]?.backRoomTimeOut || r.backRoomTimeOut
          : "",
        offline:
          isCameraUptimeEnabled &&
          cameraUptimeRows.some(
            (c) => c.cameraName.trim() || c.onlineTime.trim() || c.offlineTime.trim(),
          )
            ? "Custom"
            : normOpt(r.offline),
        offlineDetails:
          isCameraUptimeEnabled &&
          cameraUptimeRows.some(
            (c) => c.cameraName.trim() || c.onlineTime.trim() || c.offlineTime.trim(),
          )
            ? cameraUptimeRows
                .filter(
                  (c) => c.cameraName.trim() || c.onlineTime.trim() || c.offlineTime.trim(),
                )
                .map(
                  (c) =>
                    `${c.cameraName.trim() || "Camera"} (Online: ${c.onlineTime || "-"}, Offline: ${c.offlineTime || "-"})`,
                )
                .join("; ")
            : resolveCustomDetailValue(r, "offline", r.offline),
        attachments: r.attachments && r.attachments.length > 0 ? r.attachments : undefined,
        dynamicFraudFlags:
          fraudEnabled && r.dynamicFraudFlags && r.dynamicFraudFlags.length > 0
            ? r.dynamicFraudFlags
            : undefined,
      };
    };

    const flattenedAuditRows: SurveillanceAuditRow[] = editableRows.flatMap((r) => {
      const addList = r.additionalInvoices || [];
      const groupId =
        addList.length > 0
          ? r.customerGroupId || `cust-grp-${r.id}`
          : r.customerGroupId;
      const baseSerialized = serializeAuditRowWithGroup(r, groupId);
      if (addList.length === 0) {
        return [baseSerialized];
      }
      const extraSerialized: SurveillanceAuditRow[] = addList.map((inv, idx) => {
        const normalizedPt = normalizePaymentTypeSelection(inv.paymentType, inv.cash, inv.card);
        const invTaken = computeTotalTakenFromPayments(normalizedPt, inv.cash, inv.card);
        return {
          ...baseSerialized,
          id: `${r.id}-inv-${idx + 2}`,
          customerGroupId: groupId,
          invoice: inv.invoice,
          bdiTime: inv.bdiTime,
          transType: normalizeTransTypeString(inv.transType),
          transTypeDetails: "",
          deviceQuantity: "",
          invoiceAmount: inv.invoiceAmount,
          totalTaken: invTaken,
          difference: calculatePaymentDifferenceDisplay(
            inv.invoiceAmount,
            normalizedPt,
            inv.cash,
            inv.card,
          ),
          paymentType: normalizedPt,
          cash: normalizedPt === "Card" ? "" : inv.cash || "",
          card: normalizedPt === "Cash" ? "" : inv.card || "",
          splitPayments: normalizedPt === "Mix Payment" ? "YES" : "NO",
          receipt: normalizeCustomOption(inv.receipt),
          receiptDetails: "",
        };
      });
      return [baseSerialized, ...extraSerialized];
    });

    const combinedAttachments = editableRows.flatMap((r) => r.attachments || []);
    const primarySerialized = flattenedAuditRows[0] || serializeAuditRowWithGroup(primaryRow);
    const primaryClientType = normalizeClientType(
      primaryRow.clientType,
      primaryRow.b,
      primaryRow.nb,
    );

    const activeRepTimingRows = isFloorPresenceEnabled
      ? repTimingRows.filter(
          (r) => r.repName?.trim() || r.timeIn?.trim() || r.timeOut?.trim(),
        )
      : [];

    const payload = {
      requestId: reqItem.id,
      rows: flattenedAuditRows,
      repTimings: activeRepTimingRows.map((r) => ({
        id: r.id,
        repName: r.repName,
        timingType: r.timingType,
        timeIn: r.timeIn,
        timeOut: r.timeOut,
        totalTime: r.totalTime || calculateElapsedTime(r.timeIn, r.timeOut),
      })),
      cameraLogs: isCameraUptimeEnabled
        ? cameraUptimeRows
            .filter((c) => c.cameraName.trim() || c.onlineTime.trim() || c.offlineTime.trim())
            .map((c) => ({
              id: c.id,
              cameraName: c.cameraName,
              onlineTime: c.onlineTime,
              offlineTime: c.offlineTime,
            }))
        : [],
      summaryMeta:
        loomisMachineUrl.trim() ||
        safeLockerUrl.trim() ||
        differenceNotes.trim() ||
        activeRepTimingRows.length > 0
          ? {
              loomisMachineVisible: loomisMachineUrl.trim() ? "Yes" : undefined,
              loomisLink: loomisMachineUrl.trim() || undefined,
              safeLockerVisible: safeLockerUrl.trim() ? "Yes" : undefined,
              safeLockerLink: safeLockerUrl.trim() || undefined,
              reasonForDifference: differenceNotes.trim() || undefined,
            }
          : undefined,
      date: formatSurveillanceDate(primaryRow.date || reqItem.incidentDate),
      marketName: (primaryRow.marketName || reqItem.marketName || "").trim(),
      storeName: (primaryRow.storeName || reqItem.storeName || "").trim(),
      storeOpenTime: headerStoreOpenTime || undefined,
      storeCloseTime: headerStoreCloseTime || undefined,
      invoiceNo:
        flattenedAuditRows.length > 1
          ? `${primaryRow.invoice || "Audit"} (${flattenedAuditRows.length} Rows)`
          : primaryRow.invoice || "-",
      cashTime: headerStoreOpenTime || primaryRow.cashTime,
      time: primaryRow.time,
      bdiTime: primaryRow.bdiTime,
      salesRep: (primaryRow.salesRep || "").trim(),
      transType:
        editableRows.length > 1
          ? `Shift Audit (${editableRows.length} Entries)`
          : normalizeTransTypeString(primaryRow.transType) || "Audit Entry",
      transTypeDetails: resolveCustomDetailValue(primaryRow, "transType", primaryRow.transType),
      deviceQuantity: hasDeviceTypeSelected(primaryRow.transType)
        ? (primaryRow.deviceQuantity || "").trim()
        : "",
      clientType:
        primaryClientType === "Custom"
          ? "Custom"
          : primaryClientType === "Non-Buyer"
            ? "Non-Buyer"
            : "Buyer",
      clientTypeDetails: resolveCustomDetailValue(primaryRow, "clientType", primaryClientType),
      invoiceAmount: primarySerialized.invoiceAmount || "$0.00",
      totalTaken: primarySerialized.totalTaken || "$0.00",
      paymentMode:
        primarySerialized.paymentType === "Mix Payment"
          ? "Split"
          : primarySerialized.paymentType === "Card"
            ? "Card"
            : "Cash",
      difference: primarySerialized.difference,
      refundInvoice: primaryRow.refundInvoice?.trim() || "No",
      receipt: resolveYesNoValue(primaryRow.receipt),
      receiptDetails: resolveCustomDetailValue(primaryRow, "receipt", primaryRow.receipt),
      splitPayments: primarySerialized.paymentType === "Mix Payment" ? "Yes" : "No",
      fraudTransactions: resolveYesNoValue(primarySerialized.fraudTransactions),
      fraudTransactionsDetails: primarySerialized.fraudTransactionsDetails || "",
      missOpportunity: resolveYesNoValue(primarySerialized.missOpportunity),
      missOpportunityDetails: primarySerialized.missOpportunityDetails || "",
      paymentFraud: resolveYesNoValue(primarySerialized.paymentFraud),
      paymentFraudDetails: primarySerialized.paymentFraudDetails || "",
      aalSwap: resolveYesNoValue(primarySerialized.aalSwap),
      aalSwapDetails: primarySerialized.aalSwapDetails || "",
      mim: resolveYesNoValue(primarySerialized.mim),
      mimDetails: primarySerialized.mimDetails || "",
      onlineRejectedPayment: resolveYesNoValue(primarySerialized.onlineRejectedPayment),
      onlineRejectedPaymentDetails: primarySerialized.onlineRejectedPaymentDetails || "",
      notes: headerGeneralNotes.trim(),
      pitchNb: resolveYesNoValue(primarySerialized.pitchNb),
      pitchNbDetails: primarySerialized.pitchNbDetails || "",
      pitchNotes: primarySerialized.pitchNotes,
      pitchQuality:
        primarySerialized.pitchQuality === "Custom" || primarySerialized.pitchQuality === "Other"
          ? "Custom"
          : primarySerialized.pitchQuality?.trim() || "Not Observed",
      pitchQualityDetails: primarySerialized.pitchQualityDetails || "",
      showingPhone: resolveYesNoValue(primarySerialized.showingPhone),
      showingPhoneDetails: primarySerialized.showingPhoneDetails || "",
      accOffered: resolveYesNoValue(primarySerialized.accOffered),
      accOfferedDetails: primarySerialized.accOfferedDetails || "",
      maximize: resolveYesNoValue(primarySerialized.maximize),
      maximizeDetails: primarySerialized.maximizeDetails || "",
      flipping: resolveYesNoValue(primarySerialized.flipping),
      flippingDetails: primarySerialized.flippingDetails || "",
      bundleNb: primarySerialized.bundleNb,
      bundleStartB: primarySerialized.bundleStartB,
      bundleEndB: primarySerialized.bundleEndB,
      bundleAccGiven: resolveYesNoValue(primarySerialized.bundleAccGiven),
      bundleAccGivenDetails: primarySerialized.bundleAccGivenDetails || "",
      portIn: resolveYesNoValue(primarySerialized.portIn),
      portInDetails: primarySerialized.portInDetails || "",
      nonUp: resolveYesNoValue(primarySerialized.nonUp),
      nonUpDetails: primarySerialized.nonUpDetails || "",
      smartPayMentioned: resolveYesNoValue(primarySerialized.smartPayMentioned),
      smartPayMentionedDetails: primarySerialized.smartPayMentionedDetails || "",
      aalBillSame: resolveYesNoValue(primarySerialized.aalBillSame),
      aalBillSameDetails: primarySerialized.aalBillSameDetails || "",
      nameOfRepLeaving: primarySerialized.nameOfRepLeaving,
      timeLeft: primarySerialized.timeLeft,
      timeReturned: headerStoreCloseTime || primarySerialized.timeReturned,
      backRoomTimeIn: primarySerialized.backRoomTimeIn,
      backRoomTimeOut: primarySerialized.backRoomTimeOut,
      offline: resolveYesNoValue(primarySerialized.offline),
      offlineDetails: primarySerialized.offlineDetails || "",
      attachments: combinedAttachments.length > 0 ? combinedAttachments : undefined,
    };

    let savedReport: SurveillanceReport;
    try {
      savedReport = await surveillanceService.submitReport(payload);
    } catch (error) {
      toast.error(`Failed to submit report: ${(error as Error).message}`);
      setIsSubmitting(false);
      setBlockingMessage(null);
      return;
    }

    await reloadReports();

    const updatedReq: SurveillanceRequest = {
      ...reqItem,
      status: "Report Received",
      reportStatus: "Pending Review",
      linkedReportId: savedReport.id,
      preparedBy: savedReport.investigatorName,
      preparedById: savedReport.investigatorId,
      preparedByEmail: savedReport.investigatorEmail,
      preparedByPhone: savedReport.investigatorPhone,
      preparedByRole: savedReport.investigatorRole,
      preparedByDepartment: savedReport.investigatorDepartment,
      preparedAt: savedReport.submittedAt,
      rejectionReason: undefined,
      managerComments: undefined,
    };

    // Clear MMKV draft storage for this request once final submission succeeds
    surveillanceService.clearRequestDraft(reqItem.id);
    setSavedRowTimestamps({});
    setDirtyRowIds({});
    setDraftReportId(undefined);

    await reloadAgentRequests();
    setSelectedDetail(updatedReq);
    setIsSubmitting(false);
    setBlockingMessage(null);
    setIsEditingReport(false);

    toast.success("Surveillance audit report has been submitted successfully.");
  };

  // Pulls a just-submitted report back to Draft so the agent can fix
  // something they noticed right after hitting Submit - only works while
  // it's still awaiting manager review (enforced server-side too).
  const handleWithdrawSubmission = async (reportId: string, reqItem: SurveillanceRequest) => {
    setConfirmWithdrawOpen(false);
    setIsWithdrawing(true);
    setBlockingMessage("Withdrawing submission...");
    try {
      await surveillanceService.withdrawSubmission(reportId);
      await Promise.all([reloadReports(), reloadAgentRequests()]);
      setSelectedDetail({
        ...reqItem,
        status: "Report Requested",
        reportStatus: undefined,
        surveyEndsAt: undefined,
      });
      toast.success("Submission withdrawn. You can continue editing the audit.");
    } catch (error) {
      toast.error(`Failed to withdraw submission: ${(error as Error).message}`);
    } finally {
      setIsWithdrawing(false);
      setBlockingMessage(null);
    }
  };

  // Strictly the 5 requested columns: Store Name, Market, Requested Date, Requested By, Status
  const columns: Column<SurveillanceRequest>[] = useMemo(
    () => [
      {
        key: "storeName",
        header: "Store Name",
        searchValue: (r) => r.storeName || "-",
        accessor: (r) => (
          <span className="font-medium text-foreground text-sm">
            {r.storeName?.trim() ? r.storeName : "-"}
          </span>
        ),
      },
      {
        key: "market",
        header: "Market",
        searchValue: (r) => r.marketName || "-",
        accessor: (r) => (
          <span className="text-foreground text-sm">
            {r.marketName?.trim() ? r.marketName : "-"}
          </span>
        ),
      },
      {
        key: "investigation",
        header: "Investigation Reason",
        searchValue: (r) => r.title || "-",
        accessor: (r) => (
          <span className="text-foreground text-sm line-clamp-1">{r.title?.trim() ? r.title : "-"}</span>
        ),
      },
      {
        key: "requestedDate",
        header: "Requested Date",
        searchValue: (r) => formatDateTimeDisplay(r.createdAt),
        accessor: (r) => (
          <span className="text-foreground text-sm">{formatDateTimeDisplay(r.createdAt)}</span>
        ),
      },
      {
        key: "assignedDate",
        header: "Assigned Date",
        searchValue: (r) => formatDateTimeDisplay(r.assignedAt),
        accessor: (r) => (
          <span className="text-foreground text-sm">{formatDateTimeDisplay(r.assignedAt)}</span>
        ),
      },
      {
        key: "completedDate",
        header: "Completed Date",
        searchValue: (r) => formatDateTimeDisplay(r.surveyEndsAt),
        accessor: (r) => (
          <span className="text-foreground text-sm">{formatDateTimeDisplay(r.surveyEndsAt)}</span>
        ),
      },
      {
        key: "requestedBy",
        header: "Requested By",
        searchValue: (r) => r.requestedBy || "-",
        accessor: (r) => (
          <span className="text-foreground text-sm">
            {r.requestedBy?.trim() ? r.requestedBy : "-"}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        searchValue: (r) => (r.status ? STATUS_CONFIG[r.status]?.label || r.status : "-"),
        accessor: (r) => {
          if (!r.status) return <span className="text-foreground text-sm">-</span>;
          const cfg = STATUS_CONFIG[r.status] || {
            label: r.status,
            tone: "border-border text-foreground",
          };
          return (
            <Badge variant="outline" className={`text-xs font-semibold ${cfg.tone}`}>
              {cfg.label}
            </Badge>
          );
        },
      },
    ],
    [],
  );

  // Restrict Surveillance Reports page to "admin" and "user" roles
  const userRole = getSurveillanceRole(user);
  if (!canAccessSurveillanceReports(userRole)) {
    return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
  }

  if (!dataLoaded) {
    return (
      <SurveillanceListPageSkeleton
        kpiCount={5}
        kpiGridClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
        filterCount={1}
      />
    );
  }

  // VIEW 3: EDITABLE SURVEILLANCE AUDIT REPORT FORM (Opened when clicking "Submit Report" inside Report Details)
  if (selectedDetail && isEditingReport) {
    if (loadingAuditForm) {
      return <SurveillanceAuditFormSkeleton />;
    }

    const activeItem = requests.find((r) => r.id === selectedDetail.id) || selectedDetail;

    const defaultDate = formatSurveillanceDate(activeItem.incidentDate);

    return (
      <div className="relative space-y-5 pb-12 animate-fade-in">
        {blockingOverlay}
        {/* Top Bar */}
        <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCloseEditableForm}
              className="h-8 gap-1.5 px-2.5 text-xs font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Surveillance Report Detail
            </Button>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
                Submit Surveillance Audit Report
              </h1>
            </div>
          </div>
        </div>

        {/* 1. Top Badges for Auto-populated Metadata */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Badge
            variant="secondary"
            className="px-4 py-2 text-xs sm:text-sm font-semibold gap-2 bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900 shadow-2xs"
          >
            <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
            Requested Surveillance Date: {defaultDate}
          </Badge>
          <Badge
            variant="secondary"
            className="px-4 py-2 text-xs sm:text-sm font-semibold gap-2 bg-purple-50 text-purple-800 border border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900 shadow-2xs"
          >
            <MapPin className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
            Market: {activeItem.marketName || "—"}
          </Badge>
          <Badge
            variant="secondary"
            className="px-4 py-2 text-xs sm:text-sm font-semibold gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 shadow-2xs"
          >
            <StoreIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Store: {activeItem.storeName || "—"}
          </Badge>
        </div>

        {/* 2. Store Open Time (Compact borderless inline row) */}
        <div className="flex flex-wrap items-center gap-3 py-1">
          <span className="text-xs font-bold text-foreground whitespace-nowrap">
            Store Open Time:
          </span>
          <div className="w-44">
            <AmPmTimePicker
              value={headerStoreOpenTime}
              onChange={(val) => setHeaderStoreOpenTime(val)}
            />
          </div>
        </div>

        {/* 3. Add Audit Row Section & Cards */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 bg-muted/20 border p-3 rounded-xl">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Audit Rows ({editableRows.length})
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Record transaction and sales pitch audit observations below.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {editableRows.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSaveAllAuditRows(activeItem.id)}
                  className="h-9 gap-1.5 text-xs font-semibold shadow-2xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save All Audit Rows
                </Button>
              )}
              <Button
                type="button"
                onClick={async () => {
                  // Persist whatever rows are already on screen before adding
                  // a new blank one, so a row never gets silently dropped by
                  // starting the next one without being saved first.
                  if (editableRows.length > 0) {
                    await handleSaveAllAuditRows(activeItem.id);
                  }
                  handleAddAuditRow(activeItem.storeName, activeItem.marketName, defaultDate);
                }}
                className="h-9 gap-1.5 text-xs font-semibold shadow-2xs"
              >
                <Plus className="h-4 w-4" />
                Add Audit Row
              </Button>
            </div>
          </div>

          {editableRows.length === 0 ? (
            <Card className="p-8 border-dashed border-border text-center space-y-2 bg-muted/10 rounded-2xl">
              <p className="text-xs font-semibold text-foreground">
                No audit rows added yet.
              </p>
              <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
                Click the <span className="font-semibold text-foreground">"Add Audit Row"</span> button above to create a new surveillance audit entry.
              </p>
            </Card>
          ) : (
            editableRows.map((row, index) => {
              const isExpanded = expandedRowIds[row.id] ?? true;
              const rowSavedAt = savedRowTimestamps[row.id];
              const isRowDirty = Boolean(dirtyRowIds[row.id]);
              const isRowSavedClean = Boolean(rowSavedAt && !isRowDirty);
              const activePaymentType = normalizePaymentTypeSelection(
                row.paymentType,
                row.cash,
                row.card,
              );
              const computedDifference = calculatePaymentDifferenceDisplay(
                row.invoiceAmount,
                activePaymentType,
                row.cash,
                row.card,
              );
              const isInvoiceEntered = Boolean(row.invoice && row.invoice.trim().length > 0);

              return (
                <Card
                  key={row.id}
                  className={`overflow-hidden rounded-2xl bg-card shadow-sm transition-all ${
                    isExpanded
                      ? "border-[3px] border-blue-500 shadow-md ring-2 ring-blue-200 dark:border-blue-500 dark:ring-blue-900/50"
                      : "border-2 border-blue-200 hover:border-blue-300 dark:border-blue-900/60 dark:hover:border-blue-800"
                  }`}
                >
                  {/* Row Header */}
                  <div
                    className={`flex items-center justify-between gap-3 border-b-2 px-4 py-3 ${
                      isExpanded
                        ? "border-blue-200 bg-blue-50/70 dark:border-blue-900/60 dark:bg-blue-950/30"
                        : "border-blue-100 bg-blue-50/40 dark:border-blue-900/40 dark:bg-blue-950/20"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRowExpanded(row.id)}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      <Badge
                        variant="outline"
                        className={`font-mono text-xs font-semibold ${
                          isExpanded
                            ? "border-blue-500 bg-blue-500 text-white dark:border-blue-500"
                            : ""
                        }`}
                      >
                        Row #{index + 1}
                      </Badge>
                      <span className="text-sm font-semibold text-foreground">
                        {row.salesRep.trim() || "Audit Entry"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {row.invoice.trim() ? `• Invoice No: ${row.invoice}` : ""}
                        {row.time.trim() ? ` • Entrance Time: ${row.time}` : ""}
                      </span>
                      {isRowSavedClean && (
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
                        >
                          Saved
                        </Badge>
                      )}
                      {rowSavedAt && isRowDirty && (
                        <Badge
                          variant="outline"
                          className="border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400"
                        >
                          Unsaved Changes
                        </Badge>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="ml-auto h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" />
                      )}
                    </button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveAuditRow(activeItem.id, row.id)}
                      className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                      title="Remove Row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {isExpanded && (
                    <div className="p-4 space-y-5 text-xs">
                      {/* 1. Transaction & Billing Details */}
                      <div className="space-y-3 rounded-lg border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                          <div className="flex items-center gap-2 font-semibold text-foreground text-xs uppercase tracking-wide">
                            <ShoppingBag className="h-4 w-4 text-primary" />
                            1. Transaction & Billing Details
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddAdditionalInvoice(row.id)}
                            className="h-7 gap-1.5 px-2.5 text-xs font-semibold"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Invoice
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">Invoice No</Label>
                            <Input
                              value={row.invoice}
                              onChange={(e) =>
                                handleUpdateRowField(row.id, "invoice", e.target.value)
                              }
                              placeholder="e.g. INV-12345"
                            />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">Cash Time</Label>
                            <AmPmTimePicker
                              value={row.cashTime}
                              onChange={(val) => handleUpdateRowField(row.id, "cashTime", val)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              Entrance Time <span className="text-destructive">*</span>
                            </Label>
                            <AmPmTimePicker
                              value={row.time}
                              onChange={(val) => handleUpdateRowField(row.id, "time", val)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              BDI Time{isInvoiceEntered && <span className="text-destructive"> *</span>}
                            </Label>
                            <AmPmTimePicker
                              value={row.bdiTime}
                              onChange={(val) => handleUpdateRowField(row.id, "bdiTime", val)}
                            />
                          </div>

                          <RepNameCombobox
                            label="Rep Name"
                            required
                            value={row.salesRep}
                            onValueChange={(val) => handleUpdateRowField(row.id, "salesRep", val)}
                          />

                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              Transaction Type <span className="text-destructive">*</span>
                            </Label>
                            <TransactionTypeMultiSelect
                              value={row.transType}
                              options={transactionTypeOptions}
                              onChange={(nextVal) =>
                                handleUpdateRowField(row.id, "transType", nextVal)
                              }
                            />
                          </div>

                          {hasDeviceTypeSelected(row.transType) && (
                            <div className="space-y-1">
                              <Label className="text-[11px] font-semibold">
                                Device Quantity
                              </Label>
                              <Input
                                type="number"
                                min={0}
                                value={row.deviceQuantity || ""}
                                onChange={(e) =>
                                  handleUpdateRowField(row.id, "deviceQuantity", e.target.value)
                                }
                                placeholder="e.g. 1"
                              />
                            </div>
                          )}

                          <StandardSelect
                            label="Client Type"
                            required
                            options={clientTypeOptions}
                            value={normalizeClientType(row.clientType, row.b, row.nb)}
                            onValueChange={(val) => handleUpdateRowField(row.id, "clientType", val)}
                          />

                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              Invoice Amount{isInvoiceEntered && <span className="text-destructive"> *</span>}
                            </Label>
                            <Input
                              value={row.invoiceAmount}
                              onChange={(e) =>
                                handleUpdateRowField(row.id, "invoiceAmount", e.target.value)
                              }
                              placeholder="$0.00"
                            />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              Payment Type{isInvoiceEntered && <span className="text-destructive"> *</span>}
                            </Label>
                            <Select
                              value={activePaymentType}
                              onValueChange={(v) =>
                                handleUpdateRowField(row.id, "paymentType", v)
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PAYMENT_TYPE_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {(activePaymentType === "Cash" ||
                            activePaymentType === "Mix Payment") && (
                            <div className="space-y-1">
                              <Label className="text-[11px] font-semibold">
                                Cash Payment{isInvoiceEntered && <span className="text-destructive"> *</span>}
                              </Label>
                              <Input
                                value={row.cash}
                                onChange={(e) =>
                                  handleUpdateRowField(row.id, "cash", e.target.value)
                                }
                                placeholder="$0.00"
                              />
                            </div>
                          )}

                          {(activePaymentType === "Card" ||
                            activePaymentType === "Mix Payment") && (
                            <div className="space-y-1">
                              <Label className="text-[11px] font-semibold">
                                Card Payment{isInvoiceEntered && <span className="text-destructive"> *</span>}
                              </Label>
                              <Input
                                value={row.card}
                                onChange={(e) =>
                                  handleUpdateRowField(row.id, "card", e.target.value)
                                }
                                placeholder="$0.00"
                              />
                            </div>
                          )}

                          <div className="space-y-1">
                            <Label className="text-[11px] font-semibold">
                              Difference{isInvoiceEntered && <span className="text-destructive"> *</span>}
                            </Label>
                            <Input
                              value={computedDifference}
                              readOnly
                              tabIndex={-1}
                              className="bg-muted/30 font-semibold text-foreground cursor-default select-none focus-visible:ring-0"
                              placeholder="$0.00"
                            />
                          </div>

                          <StandardSelect
                            label="Receipt"
                            required={isInvoiceEntered}
                            options={YES_NO_OPTIONS}
                            value={row.receipt}
                            onValueChange={(val) => handleUpdateRowField(row.id, "receipt", val)}
                          />
                        </div>

                        {/* Additional Invoices for Same Customer */}
                        {row.additionalInvoices && row.additionalInvoices.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-dashed border-border/80">
                            {row.additionalInvoices.map((addInv, invIdx) => {
                              const addInvPt = normalizePaymentTypeSelection(
                                addInv.paymentType,
                                addInv.cash,
                                addInv.card,
                              );
                              const addInvDiff = calculatePaymentDifferenceDisplay(
                                addInv.invoiceAmount,
                                addInvPt,
                                addInv.cash,
                                addInv.card,
                              );
                              const isAddInvEntered = Boolean(addInv.invoice && addInv.invoice.trim().length > 0);
                              return (
                                <div
                                  key={addInv.id}
                                  className="rounded-lg border border-blue-200/70 bg-blue-50/35 dark:border-blue-900/50 dark:bg-blue-950/20 p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between border-b border-blue-200/60 dark:border-blue-900/40 pb-1.5">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                                      Additional Invoice #{invIdx + 2} (Same Customer)
                                    </span>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        handleRemoveAdditionalInvoice(row.id, addInv.id)
                                      }
                                      className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                      title="Remove Invoice"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        Invoice No
                                      </Label>
                                      <Input
                                        value={addInv.invoice}
                                        onChange={(e) =>
                                          handleUpdateAdditionalInvoiceField(
                                            row.id,
                                            addInv.id,
                                            "invoice",
                                            e.target.value,
                                          )
                                        }
                                        placeholder="e.g. INV-12346"
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        BDI Time{isAddInvEntered && <span className="text-destructive"> *</span>}
                                      </Label>
                                      <AmPmTimePicker
                                        value={addInv.bdiTime}
                                        onChange={(val) =>
                                          handleUpdateAdditionalInvoiceField(
                                            row.id,
                                            addInv.id,
                                            "bdiTime",
                                            val,
                                          )
                                        }
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        Transaction Type <span className="text-destructive">*</span>
                                      </Label>
                                      <TransactionTypeMultiSelect
                                        value={addInv.transType}
                                        options={transactionTypeOptions}
                                        onChange={(nextVal) =>
                                          handleUpdateAdditionalInvoiceField(
                                            row.id,
                                            addInv.id,
                                            "transType",
                                            nextVal,
                                          )
                                        }
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        Invoice Amount{isAddInvEntered && <span className="text-destructive"> *</span>}
                                      </Label>
                                      <Input
                                        value={addInv.invoiceAmount}
                                        onChange={(e) =>
                                          handleUpdateAdditionalInvoiceField(
                                            row.id,
                                            addInv.id,
                                            "invoiceAmount",
                                            e.target.value,
                                          )
                                        }
                                        placeholder="$0.00"
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        Payment Type{isAddInvEntered && <span className="text-destructive"> *</span>}
                                      </Label>
                                      <Select
                                        value={addInvPt}
                                        onValueChange={(v) =>
                                          handleUpdateAdditionalInvoiceField(
                                            row.id,
                                            addInv.id,
                                            "paymentType",
                                            v,
                                          )
                                        }
                                      >
                                        <SelectTrigger>
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {PAYMENT_TYPE_OPTIONS.map((opt) => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                              {opt.label}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>

                                    {(addInvPt === "Cash" || addInvPt === "Mix Payment") && (
                                      <div className="space-y-1">
                                        <Label className="text-[11px] font-semibold">
                                          Cash Payment{isAddInvEntered && <span className="text-destructive"> *</span>}
                                        </Label>
                                        <Input
                                          value={addInv.cash || ""}
                                          onChange={(e) =>
                                            handleUpdateAdditionalInvoiceField(
                                              row.id,
                                              addInv.id,
                                              "cash",
                                              e.target.value,
                                            )
                                          }
                                          placeholder="$0.00"
                                        />
                                      </div>
                                    )}

                                    {(addInvPt === "Card" || addInvPt === "Mix Payment") && (
                                      <div className="space-y-1">
                                        <Label className="text-[11px] font-semibold">
                                          Card Payment{isAddInvEntered && <span className="text-destructive"> *</span>}
                                        </Label>
                                        <Input
                                          value={addInv.card || ""}
                                          onChange={(e) =>
                                            handleUpdateAdditionalInvoiceField(
                                              row.id,
                                              addInv.id,
                                              "card",
                                              e.target.value,
                                            )
                                          }
                                          placeholder="$0.00"
                                        />
                                      </div>
                                    )}

                                    <div className="space-y-1">
                                      <Label className="text-[11px] font-semibold">
                                        Difference{isAddInvEntered && <span className="text-destructive"> *</span>}
                                      </Label>
                                      <Input
                                        value={addInvDiff}
                                        readOnly
                                        tabIndex={-1}
                                        className="bg-muted/30 font-semibold text-foreground cursor-default select-none focus-visible:ring-0"
                                        placeholder="$0.00"
                                      />
                                    </div>

                                    <StandardSelect
                                      label="Receipt"
                                      required={isAddInvEntered}
                                      options={YES_NO_OPTIONS}
                                      value={addInv.receipt}
                                      onValueChange={(val) =>
                                        handleUpdateAdditionalInvoiceField(
                                          row.id,
                                          addInv.id,
                                          "receipt",
                                          val,
                                        )
                                      }
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Shared Transaction Notes (stays below all primary & additional invoices) -
                            always visible now, not gated to any client/transaction type. */}
                        <div className="space-y-1 pt-2 border-t border-border/60">
                          <Label className="text-[11px] font-semibold">Transaction Notes</Label>
                          <Input
                            value={row.notes || ""}
                            onChange={(e) =>
                              handleUpdateRowField(row.id, "notes", e.target.value)
                            }
                            placeholder="Enter transaction-related notes for all invoices in this row..."
                            className="w-full"
                          />
                        </div>
                      </div>

                      {/* 2. Fraud & Compliance Verification - toggled the same way as
                          Sales Pitch & Bundle Verification (a Switch, not an Add/Remove
                          button pair). */}
                      <div className="space-y-3 rounded-lg border p-3.5">
                        <div
                          className={`flex items-center gap-2.5 font-semibold text-foreground text-xs uppercase tracking-wide ${
                            fraudSectionEnabledByRow[row.id] ? "border-b pb-2" : ""
                          }`}
                        >
                          <Switch
                            checked={Boolean(fraudSectionEnabledByRow[row.id])}
                            onCheckedChange={(checked) =>
                              setFraudSectionEnabledByRow((prev) => ({
                                ...prev,
                                [row.id]: checked,
                              }))
                            }
                            aria-label="Toggle Fraud & Compliance Verification"
                          />
                          <ShieldAlert className="h-4 w-4 text-rose-600" />
                          <span>2. Fraud & Compliance Verification</span>
                        </div>

                        {Boolean(fraudSectionEnabledByRow[row.id]) && (
                          <div className="space-y-3 pt-0.5">
                            {/* A single checkbox per item, laid out in a horizontal
                                grid - checked means YES, unchecked (the default)
                                means NO. */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              {FRAUD_VERIFICATION_ITEMS.map((item) => {
                                const isChecked =
                                  (row[item.key] || "").trim().toUpperCase() === "YES";
                                const checkboxId = `${row.id}-fraud-${item.key}`;
                                return (
                                  <div key={item.key} className="flex items-center gap-2">
                                    <Checkbox
                                      id={checkboxId}
                                      checked={isChecked}
                                      onCheckedChange={(checked) =>
                                        handleToggleFraudCheckbox(
                                          row.id,
                                          item.key,
                                          item.detailKey,
                                          Boolean(checked),
                                        )
                                      }
                                    />
                                    <Label
                                      htmlFor={checkboxId}
                                      className="text-xs font-semibold text-foreground cursor-pointer select-none"
                                    >
                                      {item.label}
                                    </Label>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Notes text areas - hidden by default, shown at the
                                bottom of the section only for items marked YES. */}
                            {FRAUD_VERIFICATION_ITEMS.filter(
                              (item) => (row[item.key] || "").trim().toUpperCase() === "YES",
                            ).length > 0 && (
                              <div className="space-y-2.5 pt-2 border-t border-border/60">
                                {FRAUD_VERIFICATION_ITEMS.filter(
                                  (item) =>
                                    (row[item.key] || "").trim().toUpperCase() === "YES",
                                ).map((item) => (
                                  <div key={item.key} className="space-y-1">
                                    <Label className="text-[11px] font-semibold">
                                      {item.label} Notes
                                    </Label>
                                    <Textarea
                                      value={row[item.detailKey] || ""}
                                      onChange={(e) =>
                                        handleUpdateRowField(
                                          row.id,
                                          item.detailKey,
                                          e.target.value,
                                        )
                                      }
                                      placeholder={item.notesPlaceholder}
                                      className="min-h-16"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Fraud Check Types a Surveillance Manager added through
                                "Manage Value Lists" beyond the fixed checks above -
                                same checkbox + notes pattern, saved into
                                row.dynamicFraudFlags instead of a dedicated column. */}
                            {dynamicFraudCheckTypes.length > 0 && (
                              <>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-border/60">
                                  {dynamicFraudCheckTypes.map((item) => {
                                    const isChecked =
                                      row.dynamicFraudFlags?.some(
                                        (f) => f.type === item.value && f.value === "YES",
                                      ) || false;
                                    const checkboxId = `${row.id}-dynfraud-${item.value}`;
                                    return (
                                      <div key={item.value} className="flex items-center gap-2">
                                        <Checkbox
                                          id={checkboxId}
                                          checked={isChecked}
                                          onCheckedChange={(checked) =>
                                            handleToggleDynamicFraudFlag(
                                              row.id,
                                              item.value,
                                              Boolean(checked),
                                            )
                                          }
                                        />
                                        <Label
                                          htmlFor={checkboxId}
                                          className="text-xs font-semibold text-foreground cursor-pointer select-none"
                                        >
                                          {item.label}
                                        </Label>
                                      </div>
                                    );
                                  })}
                                </div>

                                {(row.dynamicFraudFlags || []).filter((f) => f.value === "YES")
                                  .length > 0 && (
                                  <div className="space-y-2.5 pt-2 border-t border-border/60">
                                    {(row.dynamicFraudFlags || [])
                                      .filter((f) => f.value === "YES")
                                      .map((f) => (
                                        <div key={f.type} className="space-y-1">
                                          <Label className="text-[11px] font-semibold">
                                            {dynamicFraudCheckTypes.find((o) => o.value === f.type)
                                              ?.label || f.type}{" "}
                                            Notes
                                          </Label>
                                          <Textarea
                                            value={f.notes || ""}
                                            onChange={(e) =>
                                              handleUpdateDynamicFraudFlagNotes(
                                                row.id,
                                                f.type,
                                                e.target.value,
                                              )
                                            }
                                            className="min-h-16"
                                          />
                                        </div>
                                      ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 3. Sales Pitch & Bundle Verification - available for every
                          customer, with or without an Invoice Number. */}
                      <div className="space-y-3 rounded-lg border p-3.5">
                        <div
                          className={`flex items-center gap-2.5 font-semibold text-foreground text-xs uppercase tracking-wide ${
                            salesPitchSectionEnabledByRow[row.id] ? "border-b pb-2" : ""
                          }`}
                        >
                          <Switch
                            checked={Boolean(salesPitchSectionEnabledByRow[row.id])}
                            onCheckedChange={(checked) =>
                              setSalesPitchSectionEnabledByRow((prev) => ({
                                ...prev,
                                [row.id]: checked,
                              }))
                            }
                            aria-label="Toggle Sales Pitch & Bundle Verification"
                          />
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          <span>3. Sales Pitch & Bundle Verification</span>
                        </div>

                        {Boolean(salesPitchSectionEnabledByRow[row.id]) && (
                          <>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <StandardRadioGroup
                                label="Pitch Quality"
                                options={PITCH_QUALITY_OPTIONS}
                                value={normalizePitchQualitySelectValue(row.pitchQuality)}
                                onValueChange={(val) =>
                                  handleUpdateRowField(row.id, "pitchQuality", val)
                                }
                              />

                              {(
                                [
                                  { key: "showingPhone", label: "Showing Phone?" },
                                  { key: "accOffered", label: "Acc Offered" },
                                  { key: "maximize", label: "Maximize" },
                                ] as const
                              ).map((field) => (
                                <StandardRadioGroup
                                  key={field.key}
                                  label={field.label}
                                  options={YES_NO_OPTIONS}
                                  value={row[field.key]}
                                  onValueChange={(val) =>
                                    handleUpdateRowField(row.id, field.key, val)
                                  }
                                />
                              ))}

                              <div className="space-y-1">
                                <Label className="text-[11px] font-semibold">Bundle NB</Label>
                                <Input
                                  value={row.bundleNb}
                                  onChange={(e) =>
                                    handleUpdateRowField(row.id, "bundleNb", e.target.value)
                                  }
                                  placeholder="e.g. Standard Bundle"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] font-semibold">Bundle-Start B</Label>
                                <Input
                                  value={row.bundleStartB}
                                  onChange={(e) =>
                                    handleUpdateRowField(row.id, "bundleStartB", e.target.value)
                                  }
                                  placeholder="e.g. Case"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] font-semibold">Bundle-End B</Label>
                                <Input
                                  value={row.bundleEndB}
                                  onChange={(e) =>
                                    handleUpdateRowField(row.id, "bundleEndB", e.target.value)
                                  }
                                  placeholder="e.g. Charger"
                                />
                              </div>

                              <StandardRadioGroup
                                label="Bundle Acc Given"
                                options={YES_NO_OPTIONS}
                                value={row.bundleAccGiven}
                                onValueChange={(val) =>
                                  handleUpdateRowField(row.id, "bundleAccGiven", val)
                                }
                              />
                            </div>

                            {(normalizePitchQualitySelectValue(row.pitchQuality) === "Average" ||
                              normalizePitchQualitySelectValue(row.pitchQuality) === "Poor") && (
                              <div className="space-y-1 pt-1">
                                <Label className="text-[11px] font-semibold">Pitch Notes</Label>
                                <Input
                                  value={row.pitchNotes}
                                  onChange={(e) =>
                                    handleUpdateRowField(row.id, "pitchNotes", e.target.value)
                                  }
                                  placeholder="Enter customer response, accessory pitch, and closing notes..."
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Row-level save status (saving happens via the single
                          "Save All Audit Rows" action above/below the list) */}
                      <div className="flex flex-wrap items-center gap-1.5 border-t pt-3 text-xs">
                        {isRowSavedClean ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Saved at{" "}
                            {new Date(rowSavedAt).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                        ) : rowSavedAt && isRowDirty ? (
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            Unsaved changes in this row — use "Save All Audit Rows" to update.
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            Not saved yet — use "Save All Audit Rows" above or below the list.
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })
          )}

          {editableRows.length > 0 && (
            <div className="space-y-2.5 bg-muted/20 border p-3 rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300">
                    Total Rows:
                    <span className="font-bold">{editableRows.length}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-400">
                    Total Amount:
                    <span className="font-bold">${totalAuditAmount.toFixed(2)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-400">
                    Total No of Invoices:
                    <span className="font-bold">{totalAuditInvoiceCount}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400">
                    Total Difference:
                    <span className="font-bold">${totalAuditDifference.toFixed(2)}</span>
                  </span>
                </div>
                <Button
                  type="button"
                  onClick={() => handleSaveAllAuditRows(activeItem.id)}
                  className="h-9 gap-1.5 px-4 text-xs font-semibold shadow-2xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save All Audit Rows
                </Button>
              </div>

              {isDifferenceNotesRequired && (
                <div className="space-y-1 pt-1">
                  <Label className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    Difference Notes <span className="text-rose-600">*</span>
                    <span className="ml-1 font-normal text-muted-foreground">
                      (required - total difference exceeds +/- $5)
                    </span>
                  </Label>
                  <Input
                    value={differenceNotes}
                    onChange={(e) => setDifferenceNotes(e.target.value)}
                    placeholder="Explain the reason for this difference..."
                    className="w-full border-amber-300 focus-visible:ring-amber-400"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Floor Presence & Rep Timings Section */}
        <Card className="p-4 border-border/80 shadow-2xs bg-card space-y-3">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              isFloorPresenceEnabled ? "border-b pb-2.5" : ""
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2.5">
              <Switch
                checked={isFloorPresenceEnabled}
                onCheckedChange={setIsFloorPresenceEnabled}
                aria-label="Toggle Floor Presence & Rep Timings"
              />
              <Clock className="h-4 w-4 text-primary" />
              <span>Floor Presence & Rep Timings</span>
            </div>
            {isFloorPresenceEnabled && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveAllRepTimings}
                  className={
                    isTimingSectionDirty
                      ? "bg-blue-600 hover:bg-blue-700 text-white shadow-xs font-semibold h-8 px-3 text-xs gap-1.5"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 font-semibold h-8 px-3 text-xs gap-1.5"
                  }
                >
                  {isTimingSectionDirty ? (
                    <Save className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {isTimingSectionDirty ? "Save" : "Saved"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddRepTimingRow}
                  className="h-8 gap-1.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </Button>
              </div>
            )}
          </div>

          {isFloorPresenceEnabled && (
            <div className="divide-y divide-border/60">
              {repTimingRows.map((timingRow) => (
                <div
                  key={timingRow.id}
                  className="py-2.5 first:pt-1 last:pb-1 flex items-end gap-2.5"
                >
                  <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 min-w-0 items-end">
                    {/* 1. Name of Rep Leaving */}
                    <div className="min-w-0">
                      <RepNameCombobox
                        label="Name of Rep Leaving"
                        value={timingRow.repName}
                        onValueChange={(val) =>
                          handleUpdateRepTimingField(timingRow.id, "repName", val)
                        }
                      />
                    </div>

                    {/* 2. Store Left / Back Room Radio Selection */}
                    <div className="min-w-0 space-y-1">
                      <Label className="text-[11px] font-semibold text-foreground">
                        Movement Type
                      </Label>
                      <RadioGroup
                        value={timingRow.timingType}
                        onValueChange={(val) =>
                          handleUpdateRepTimingField(
                            timingRow.id,
                            "timingType",
                            val as RepTimingType,
                          )
                        }
                        className="flex h-9 items-center gap-4 rounded-md border border-input bg-transparent px-3 shadow-xs"
                      >
                        <div className="flex items-center gap-1.5">
                          <RadioGroupItem
                            value="Store Left"
                            id={`${timingRow.id}-store-left`}
                          />
                          <Label
                            htmlFor={`${timingRow.id}-store-left`}
                            className="text-xs font-medium cursor-pointer select-none whitespace-nowrap"
                          >
                            Store Left
                          </Label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <RadioGroupItem
                            value="Back Room"
                            id={`${timingRow.id}-back-room`}
                          />
                          <Label
                            htmlFor={`${timingRow.id}-back-room`}
                            className="text-xs font-medium cursor-pointer select-none whitespace-nowrap"
                          >
                            Back Room
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>

                    {/* 3. Start time — "Time Out" for Store Left, "Time In" for Back Room */}
                    <div className="min-w-0 space-y-1">
                      <Label className="text-[11px] font-semibold text-foreground">
                        {getRepTimingLabels(timingRow.timingType).start}
                      </Label>
                      <AmPmTimePicker
                        value={timingRow.timeIn}
                        onChange={(val) =>
                          handleUpdateRepTimingField(timingRow.id, "timeIn", val)
                        }
                      />
                    </div>

                    {/* 4. End time — "Time In" for Store Left, "Time Out" for Back Room */}
                    <div className="min-w-0 space-y-1">
                      <Label
                        className={`text-[11px] font-semibold ${
                          !timingRow.timeIn || !timingRow.timeIn.trim()
                            ? "text-muted-foreground"
                            : "text-foreground"
                        }`}
                      >
                        {getRepTimingLabels(timingRow.timingType).end}
                      </Label>
                      <AmPmTimePicker
                        value={timingRow.timeOut}
                        disabled={!timingRow.timeIn || !timingRow.timeIn.trim()}
                        onChange={(val) =>
                          handleUpdateRepTimingField(timingRow.id, "timeOut", val)
                        }
                      />
                      {isTimingEndBeforeStart(timingRow.timeIn, timingRow.timeOut) && (
                        <p className="text-[10px] font-medium text-rose-600">
                          Must be after {getRepTimingLabels(timingRow.timingType).start}
                        </p>
                      )}
                    </div>

                    {/* 5. Total Time */}
                    <div className="min-w-0 space-y-1">
                      <Label className="text-[11px] font-semibold text-foreground">Total Time</Label>
                      <Input
                        value={
                          timingRow.totalTime ||
                          calculateElapsedTime(timingRow.timeIn, timingRow.timeOut)
                        }
                        readOnly
                        tabIndex={-1}
                        className="h-9 bg-muted/30 font-medium text-foreground cursor-default select-none focus-visible:ring-0 text-xs"
                        placeholder="—"
                      />
                    </div>
                  </div>

                  {/* Delete Button at end */}
                  <div className="flex items-center pb-0.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveRepTimingRow(timingRow.id)}
                      className="h-9 w-9 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                      title="Delete row"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 5. Camera Uptime Logs Section */}
        <Card className="p-4 border-border/80 shadow-2xs bg-card space-y-3">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              isCameraUptimeEnabled ? "border-b pb-2.5" : ""
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2.5">
              <Switch
                checked={isCameraUptimeEnabled}
                onCheckedChange={setIsCameraUptimeEnabled}
                aria-label="Toggle Camera Uptime Logs"
              />
              <Video className="h-4 w-4 text-primary" />
              <span>Camera Uptime Logs</span>
            </div>
            {isCameraUptimeEnabled && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveAllCameraUptimeLogs}
                  className={
                    isCameraUptimeDirty
                      ? "bg-blue-600 hover:bg-blue-700 text-white shadow-xs font-semibold h-8 px-3 text-xs gap-1.5"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 font-semibold h-8 px-3 text-xs gap-1.5"
                  }
                >
                  {isCameraUptimeDirty ? (
                    <Save className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {isCameraUptimeDirty ? "Save" : "Saved"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCameraUptimeRow}
                  className="h-8 gap-1.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </Button>
              </div>
            )}
          </div>

          {isCameraUptimeEnabled && (
            <div className="divide-y divide-border/60">
              {cameraUptimeRows.map((camRow) => (
                <div
                  key={camRow.id}
                  className="py-2.5 first:pt-1 last:pb-1 flex flex-wrap lg:flex-nowrap items-end gap-2.5"
                >
                  {/* Camera Name Textbox */}
                  <div className="flex-1 min-w-[180px] space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      Camera Name
                    </Label>
                    <Input
                      value={camRow.cameraName}
                      onChange={(e) =>
                        handleUpdateCameraUptimeField(
                          camRow.id,
                          "cameraName",
                          e.target.value,
                        )
                      }
                      placeholder="Enter camera name (e.g. Sales Floor Cam #1)"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Online Time */}
                  <div className="flex-1 min-w-[140px] space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      Online Time
                    </Label>
                    <AmPmTimePicker
                      value={camRow.onlineTime}
                      onChange={(val) =>
                        handleUpdateCameraUptimeField(camRow.id, "onlineTime", val)
                      }
                    />
                  </div>

                  {/* Offline Time */}
                  <div className="flex-1 min-w-[140px] space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      Offline Time
                    </Label>
                    <AmPmTimePicker
                      value={camRow.offlineTime}
                      onChange={(val) =>
                        handleUpdateCameraUptimeField(camRow.id, "offlineTime", val)
                      }
                    />
                  </div>

                  {/* Delete Button at end */}
                  <div className="flex items-center pb-0.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveCameraUptimeRow(camRow.id)}
                      className="h-9 w-9 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                      title="Delete row"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 6. Loomis Machine & Safe Locker URL Section */}
        <Card className="p-4 border-border/80 shadow-2xs bg-card space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2 border-b pb-2.5">
            <Link2 className="h-4 w-4 text-primary" />
            <span>Loomis Machine &amp; Safe Locker</span>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-foreground">
                Loomis Machine
              </Label>
              <Input
                type="url"
                value={loomisMachineUrl}
                onChange={(e) => setLoomisMachineUrl(e.target.value)}
                placeholder="Paste Loomis Machine footage / verification URL (e.g. https://...)"
                className="h-9 w-full text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-foreground">
                Safe Locker
              </Label>
              <Input
                type="url"
                value={safeLockerUrl}
                onChange={(e) => setSafeLockerUrl(e.target.value)}
                placeholder="Paste Safe Locker footage / verification URL (e.g. https://...)"
                className="h-9 w-full text-xs font-mono"
              />
            </div>
          </div>
        </Card>

        {/* 7. Store Close Time (Compact borderless inline row) */}
        <div className="flex flex-wrap items-center gap-3 py-1">
          <span className="text-xs font-bold text-foreground whitespace-nowrap">
            Store Close Time:
          </span>
          <div className="w-44">
            <AmPmTimePicker
              value={headerStoreCloseTime}
              onChange={(val) => setHeaderStoreCloseTime(val)}
            />
          </div>
        </div>

        {/* 6. General Notes Section */}
        <Card className="p-4 border-border/80 shadow-2xs bg-card space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2 border-b pb-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            General Notes <span className="text-[10px] font-normal text-muted-foreground lowercase">(optional)</span>
          </div>
          <Textarea
            value={headerGeneralNotes}
            onChange={(e) => setHeaderGeneralNotes(e.target.value)}
            placeholder="Enter any additional general notes, overall store observations, or audit summary..."
            rows={3}
            className="text-xs"
          />
        </Card>

        {/* Bottom Action Footer */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={handleCloseEditableForm}
            className="text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isSubmitting}
            onClick={handleRequestSubmitConfirmation}
            className="gap-2 text-xs font-semibold"
          >
            <Send className="h-3.5 w-3.5" />
            {isSubmitting ? "Submitting..." : "Submit Report"}
          </Button>
        </div>

        {/* Submit Report Confirmation Modal */}
        <AlertDialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirm Report Submission</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to submit this surveillance audit report? Once submitted, this
                report will be finalized for management review and cannot be modified later.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={isSubmitting}
                onClick={() => handleSubmitEditableReport(activeItem)}
              >
                {isSubmitting ? "Submitting..." : "Confirm & Submit"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  // VIEW 2: REPORT DETAILS PAGE (Consistent UI format matching Request Details)
  if (selectedDetail) {
    const item = requests.find((r) => r.id === selectedDetail.id) || selectedDetail;
    const statusCfg = STATUS_CONFIG[item.status] || STATUS_CONFIG["Report Requested"];

    const linkedReport = reports.find(
      (rep) => rep.id === item.linkedReportId || rep.requestId === item.id,
    );
    const targetReportId = item.linkedReportId || linkedReport?.id;
    const givenRating = item.managerRating ?? linkedReport?.managerRating;
    const ratingReviewer = item.reportApprovedBy || linkedReport?.reviewedBy;

    // "Start" vs "Resume" - a Draft report (synced progress) or a local-only
    // MMKV draft (not yet synced) both mean there's something to pick back
    // up, not a fresh audit.
    const hasSavedProgress =
      linkedReport?.status === "Draft" || surveillanceService.getDraftRows(item.id).length > 0;

    return (
      <div className="relative space-y-5 animate-fade-in">
        {blockingOverlay}
        {/* Top Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedDetail(null)}
              className="h-9 gap-1.5 rounded-xl px-3.5 text-xs font-medium bg-background shadow-xs whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Submit Report
            </Button>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground leading-tight">
                Submit Report
              </p>
              <h1 className="font-display text-2xl font-bold tracking-tight text-foreground leading-tight">
                Surveillance Report Detail
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {item.status === "Report Requested" ? (
              <Button
                onClick={() => handleOpenEditableForm(item)}
                className="h-9 gap-1.5 rounded-xl px-4 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4" />
                {hasSavedProgress ? "Resume Surveillance" : "Start Surveillance"}
              </Button>
            ) : item.status === "Rejected" || linkedReport?.status === "Rejected" ? (
              <Button
                onClick={() => handleOpenEditableForm(item)}
                className="h-9 gap-1.5 rounded-xl px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4" />
                Resubmit
              </Button>
            ) : (
              Boolean(targetReportId) && (
                <>
                  {item.status === "Report Received" && (
                    <Button
                      variant="outline"
                      disabled={isWithdrawing}
                      onClick={() => setConfirmWithdrawOpen(true)}
                      className="h-9 gap-1.5 rounded-xl px-4 text-xs font-semibold border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100/80 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70 shadow-xs whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Withdraw Submission
                    </Button>
                  )}
                  <Button
                    onClick={() => navigate(`/surveillance/reports/submitted/${targetReportId}`)}
                    className="h-9 gap-1.5 rounded-xl px-4 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-4 w-4" />
                    View Report
                  </Button>
                </>
              )
            )}
          </div>
        </div>

        {/* Withdraw Submission Confirmation Modal */}
        <AlertDialog open={confirmWithdrawOpen} onOpenChange={setConfirmWithdrawOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Withdraw Submission?</AlertDialogTitle>
              <AlertDialogDescription>
                This pulls the report back to draft so you can keep editing it. Your manager will
                no longer see it as submitted until you resubmit.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isWithdrawing}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={isWithdrawing}
                onClick={() => targetReportId && handleWithdrawSubmission(targetReportId, item)}
              >
                {isWithdrawing ? "Withdrawing..." : "Withdraw Submission"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Store Header with Right-Aligned Market Tag + 6 Ordered Summary Cards */}
        <Card className="p-6 rounded-2xl border-border/70 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-900/50 shrink-0">
                <StoreIcon className="h-5 w-5" />
              </div>
              <h2 className="font-display text-lg font-bold text-foreground tracking-tight truncate">
                {item.storeName}
              </h2>
            </div>

            {item.marketName && (
              <Badge
                variant="outline"
                className="gap-1.5 rounded-lg border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300 shrink-0"
              >
                <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{item.marketName}</span>
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* 1. Surveillance Date Card - Purple */}
            <div className="flex items-start gap-3.5 rounded-xl border border-purple-200/80 bg-purple-50/60 p-4 dark:border-purple-900/50 dark:bg-purple-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-purple-600 border border-purple-100 shadow-2xs dark:bg-purple-950 dark:text-purple-400 dark:border-purple-900 shrink-0">
                <Calendar className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-purple-700/80 dark:text-purple-300/80">
                  Surveillance date
                </div>
                <div className="text-sm font-bold text-purple-950 dark:text-purple-100 tabular-nums mt-0.5">
                  {formatDisplayDate(item.incidentDate)}
                </div>
              </div>
            </div>

            {/* 2. Priority Card - Orange */}
            <div className="flex items-start gap-3.5 rounded-xl border border-orange-200/80 bg-orange-50/60 p-4 dark:border-orange-900/50 dark:bg-orange-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-orange-600 border border-orange-100 shadow-2xs dark:bg-orange-950 dark:text-orange-400 dark:border-orange-900 shrink-0">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-orange-700/80 dark:text-orange-300/80">
                  Priority
                </div>
                <div className="text-sm font-bold text-orange-950 dark:text-orange-100 capitalize mt-0.5">
                  {formatPriorityLabel(item.priority)}
                </div>
              </div>
            </div>

            {/* 3. Current Status Card - Amber */}
            <div className="flex items-start gap-3.5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 dark:border-amber-900/50 dark:bg-amber-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-amber-100 shadow-2xs dark:bg-amber-950 dark:border-amber-900 shrink-0">
                <span className={`h-2.5 w-2.5 rounded-full ${statusCfg.dotClass}`} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-amber-800/80 dark:text-amber-300/80">
                  Current status
                </div>
                <div className={`text-sm font-bold mt-0.5 ${statusCfg.textClass}`}>
                  {statusCfg.label}
                </div>
              </div>
            </div>

            {/* 4. Requested By Card - Cyan */}
            <div className="flex items-start gap-3.5 rounded-xl border border-cyan-200/80 bg-cyan-50/60 p-4 dark:border-cyan-900/50 dark:bg-cyan-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-cyan-600 border border-cyan-100 shadow-2xs dark:bg-cyan-950 dark:text-cyan-400 dark:border-cyan-900 shrink-0">
                <UserIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-cyan-700/80 dark:text-cyan-300/80">
                  Requested by
                </div>
                <div className="text-sm font-bold text-cyan-950 dark:text-cyan-100 truncate mt-0.5">
                  {item.requestedBy}
                </div>
              </div>
            </div>

            {/* 5. Survey Starts At Card - Indigo */}
            <div className="flex items-start gap-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-indigo-600 border border-indigo-100 shadow-2xs dark:bg-indigo-950 dark:text-indigo-400 dark:border-indigo-900 shrink-0">
                <Clock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-indigo-700/80 dark:text-indigo-300/80">
                  Survey starts at
                </div>
                <div className="text-sm font-bold text-indigo-950 dark:text-indigo-100 tabular-nums mt-0.5">
                  {(() => {
                    const startRaw =
                      item.surveyStartsAt || item.assignedAt || item.approvedAt || item.createdAt;
                    return startRaw ? formatDateTimeDisplay(startRaw) : "-";
                  })()}
                </div>
              </div>
            </div>

            {/* 6. Survey Ends At Card - Teal */}
            <div className="flex items-start gap-3.5 rounded-xl border border-teal-200/80 bg-teal-50/60 p-4 dark:border-teal-900/50 dark:bg-teal-950/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-teal-600 border border-teal-100 shadow-2xs dark:bg-teal-950 dark:text-teal-400 dark:border-teal-900 shrink-0">
                <Clock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-teal-700/80 dark:text-teal-300/80">
                  Survey ends at
                </div>
                <div className="text-sm font-bold text-teal-950 dark:text-teal-100 tabular-nums mt-0.5">
                  {(() => {
                    const isSurveyEnded =
                      (item.status === "Report Received" ||
                        item.status === "Approved" ||
                        item.status === "Completed") &&
                      item.reportStatus !== "Rejected" &&
                      linkedReport?.status !== "Rejected";
                    if (!isSurveyEnded) return "-";
                    const endRaw =
                      item.surveyEndsAt ||
                      item.preparedAt ||
                      (linkedReport && linkedReport.status !== "Draft"
                        ? linkedReport.submittedAt
                        : undefined) ||
                      item.reportApprovedAt ||
                      linkedReport?.reviewedAt;
                    return endRaw ? formatDateTimeDisplay(endRaw) : "-";
                  })()}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Investigation Scope Section */}
        <Card className="p-6 rounded-2xl border-border/70 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-900/50 shrink-0">
              <Search className="h-4 w-4" />
            </div>
            <h3 className="font-display text-base font-bold text-foreground">
              Investigation scope
            </h3>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              REASON / INCIDENT SUMMARY
            </div>
            <div className="text-base font-bold text-foreground">{item.title}</div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              SPECIAL INSTRUCTIONS FROM REQUESTER
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/45 p-4 text-xs text-foreground leading-relaxed dark:border-indigo-900/40 dark:bg-indigo-950/25">
              <MessageSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <p className="whitespace-pre-wrap">
                {item.notes ||
                  "No additional context or special instructions were provided by the requester."}
              </p>
            </div>
          </div>
        </Card>

        {/* Read-Only Report Rating Card (Displayed when a rating has been given) */}
        {Boolean(givenRating && givenRating > 0) && (
          <Card className="p-5 rounded-2xl border-amber-200/90 bg-amber-50/40 dark:bg-amber-950/20 dark:border-amber-900/50 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400 shrink-0" />
                  <span>Report Rating</span>
                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-100/70 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-medium"
                  >
                    View Only
                  </Badge>
                </div>
                {ratingReviewer && (
                  <p className="text-xs text-muted-foreground">
                    Rated by{" "}
                    <strong className="font-semibold text-foreground">{ratingReviewer}</strong>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 select-none pointer-events-none">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`h-4 w-4 ${
                        s <= (givenRating || 0)
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/30"
                      }`}
                    />
                  ))}
                </div>
                <span className="ml-1 text-xs font-semibold text-foreground">
                  {givenRating} / 5
                </span>
              </div>
            </div>
          </Card>
        )}

        {/* Rejection Reason Section (Displayed when rejected) */}
        {(item.status === "Rejected" ||
          item.reportStatus === "Rejected" ||
          Boolean(
            item.rejectionReason || (item.status !== "Approved" && item.managerComments),
          )) && (
          <Card className="p-5 rounded-2xl border-rose-200/90 bg-rose-50/50 dark:bg-rose-950/20 dark:border-rose-900/60 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-rose-200/80 dark:border-rose-900/40 pb-2">
              <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200 font-semibold text-sm">
                <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>Rejection Reason</span>
              </div>
              <Badge
                variant="outline"
                className="border-rose-300 bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 text-xs font-semibold"
              >
                Rejected
              </Badge>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3.5 rounded-xl border border-rose-200/90 bg-white/90 dark:bg-card text-foreground leading-relaxed whitespace-pre-wrap text-xs shadow-xs font-medium">
                {item.rejectionReason ||
                  item.managerComments ||
                  "This report was declined during management review."}
              </div>

              {(item.reportApprovedBy || item.approvedBy) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-1 px-0.5">
                  <span>
                    Reviewed by:{" "}
                    <strong className="text-foreground font-semibold">
                      {item.reportApprovedBy || item.approvedBy}
                    </strong>
                  </span>
                  {(item.reportApprovedAt || item.approvedAt) && (
                    <span>
                      Date: {formatDateTimeDisplay(item.reportApprovedAt || item.approvedAt || "")}
                    </span>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Bottom 2-Column Section: "Requested by" & "Prepared by" with Distinct Colors */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* Left Card: Requested by (Blue Tint) */}
          <Card className="p-6 rounded-2xl border-blue-200/80 bg-blue-50/35 dark:bg-blue-950/20 dark:border-blue-900/50 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-900/80 dark:text-blue-300">
                Requested by
              </div>

              <div className="flex items-center gap-3.5 border-b border-blue-200/60 dark:border-blue-900/50 pb-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white font-display text-sm font-bold shadow-xs shrink-0">
                  {getInitials(item.requestedBy)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-base font-bold text-foreground truncate">
                    {item.requestedBy}
                  </div>
                  <span className="inline-flex items-center rounded-md bg-blue-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
                    {item.requesterRole}
                  </span>
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-blue-600 border border-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900 shrink-0">
                    <Mail className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Email</div>
                    <div className="font-medium text-blue-700 dark:text-blue-300 break-all">
                      {item.requesterEmail || "david.kim@techno-communications.com"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-blue-600 border border-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900 shrink-0">
                    <Phone className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Phone</div>
                    <div className="font-medium text-blue-700 dark:text-blue-300 tabular-nums">
                      {item.requesterPhone || "+1 (214) 555-0192"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-blue-600 border border-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900 shrink-0">
                    <Building2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Department</div>
                    <div className="font-medium text-foreground">
                      {item.requesterDepartment || "Regional Operations"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-blue-600 border border-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900 shrink-0">
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Request received at</div>
                    <div className="font-medium text-foreground tabular-nums">
                      {formatDateTimeDisplay(item.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Right Card: Prepared by (Emerald Tint) */}
          <Card className="p-6 rounded-2xl border-emerald-200/80 bg-emerald-50/35 dark:bg-emerald-950/20 dark:border-emerald-900/50 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-900/80 dark:text-emerald-300">
                Prepared by
              </div>

              <div className="flex items-center gap-3.5 border-b border-emerald-200/60 dark:border-emerald-900/50 pb-4">
                {item.preparedBy ? (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white font-display text-sm font-bold shadow-xs shrink-0">
                    {getInitials(item.preparedBy)}
                  </div>
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-emerald-300 bg-white/80 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 shrink-0">
                    <UserIcon className="h-5 w-5" />
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <div className="text-base font-bold text-foreground truncate">
                    {item.preparedBy || "—"}
                  </div>

                  {item.preparedBy ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      {item.preparedByRole || "Surveillance Auditor"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Awaiting submission
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900 shrink-0">
                    <Mail className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Email</div>
                    <div className="font-medium text-foreground break-all">
                      {item.preparedByEmail || "—"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900 shrink-0">
                    <Phone className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Phone</div>
                    <div className="font-medium text-foreground tabular-nums">
                      {item.preparedByPhone || "—"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900 shrink-0">
                    <Building2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Department</div>
                    <div className="font-medium text-foreground">
                      {item.preparedByDepartment ||
                        (item.preparedBy ? "Surveillance & Loss Prevention" : "—")}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-emerald-600 border border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900 shrink-0">
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Submitted at</div>
                    <div className="font-medium text-foreground tabular-nums">
                      {item.preparedAt ? formatDateTimeDisplay(item.preparedAt) : "—"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {!item.preparedBy && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-900 leading-relaxed dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <Clock className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  No surveillance audit report submitted yet. Click &quot;
                  {hasSavedProgress ? "Resume Surveillance" : "Start Surveillance"}&quot; above to
                  prepare and submit the report.
                </span>
              </div>
            )}

            {item.preparedBy && item.status === "Approved" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/80 p-3.5 text-xs text-emerald-900 leading-relaxed dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Surveillance audit report has been reviewed and approved by management.</span>
              </div>
            )}
          </Card>
        </div>
      </div>
    );
  }

  // VIEW 1 (DEFAULT): SURVEILLANCE REPORTS LIST TABLE
  return (
    <div className="relative space-y-6">
      {blockingOverlay}
      {/* Clean Header without View As tag or filters */}
      <div className="border-b pb-4">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Submit Report
          </h1>
        </div>
        <p className="text-sm text-muted-foreground mt-0.5">
          Click any row to view report details or submit a surveillance audit report.
        </p>
      </div>

      {/* Top Dashboard Summary Cards (5 Distinct Colors — Clickable to filter rows) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* Card 1: Total Requests Received (Blue tone — Default selected) */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() => setCardFilter("all")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setCardFilter("all");
          }}
          className={`p-4 cursor-pointer transition-all border-blue-200 bg-blue-50/50 hover:bg-blue-50/80 dark:bg-blue-950/20 dark:border-blue-900/50 ${
            cardFilter === "all" ? "ring-2 ring-blue-500/70 shadow-xs" : ""
          }`}
        >
          <div className="text-xs text-blue-800 dark:text-blue-300 font-medium uppercase tracking-wider">
            Total Requests Received
          </div>
          <div className="mt-1 text-2xl font-bold font-display text-blue-950 dark:text-blue-100 tabular-nums">
            {metrics.total}
          </div>
        </Card>

        {/* Card 2: Total Submitted (Purple tone) */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() => setCardFilter("submitted")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setCardFilter("submitted");
          }}
          className={`p-4 cursor-pointer transition-all border-purple-300/80 bg-purple-50/50 hover:bg-purple-50/80 dark:bg-purple-950/20 dark:border-purple-900/50 ${
            cardFilter === "submitted" ? "ring-2 ring-purple-500/70 shadow-xs" : ""
          }`}
        >
          <div className="text-xs text-purple-800 dark:text-purple-300 font-medium uppercase tracking-wider">
            Total Submitted
          </div>
          <div className="mt-1 text-2xl font-bold font-display text-purple-950 dark:text-purple-100 tabular-nums">
            {metrics.submitted}
          </div>
        </Card>

        {/* Card 3: Pending (Amber tone) */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() => setCardFilter("pending")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setCardFilter("pending");
          }}
          className={`p-4 cursor-pointer transition-all border-amber-300/80 bg-amber-50/50 hover:bg-amber-50/80 dark:bg-amber-950/20 dark:border-amber-900/50 ${
            cardFilter === "pending" ? "ring-2 ring-amber-500/70 shadow-xs" : ""
          }`}
        >
          <div className="text-xs text-amber-800 dark:text-amber-300 font-medium uppercase tracking-wider">
            Pending
          </div>
          <div className="mt-1 text-2xl font-bold font-display text-amber-950 dark:text-amber-100 tabular-nums">
            {metrics.pending}
          </div>
        </Card>

        {/* Card 4: Rejected (Rose tone) */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() => setCardFilter("rejected")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setCardFilter("rejected");
          }}
          className={`p-4 cursor-pointer transition-all border-rose-300/80 bg-rose-50/50 hover:bg-rose-50/80 dark:bg-rose-950/20 dark:border-rose-900/50 ${
            cardFilter === "rejected" ? "ring-2 ring-rose-500/70 shadow-xs" : ""
          }`}
        >
          <div className="text-xs text-rose-800 dark:text-rose-300 font-medium uppercase tracking-wider">
            Rejected
          </div>
          <div className="mt-1 text-2xl font-bold font-display text-rose-950 dark:text-rose-100 tabular-nums">
            {metrics.rejected}
          </div>
        </Card>

        {/* Card 5: Approved (Emerald tone) */}
        <Card
          role="button"
          tabIndex={0}
          onClick={() => setCardFilter("approved")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setCardFilter("approved");
          }}
          className={`p-4 cursor-pointer transition-all border-emerald-300/80 bg-emerald-50/50 hover:bg-emerald-50/80 dark:bg-emerald-950/20 dark:border-emerald-900/50 ${
            cardFilter === "approved" ? "ring-2 ring-emerald-500/70 shadow-xs" : ""
          }`}
        >
          <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium uppercase tracking-wider">
            Approved
          </div>
          <div className="mt-1 text-2xl font-bold font-display text-emerald-950 dark:text-emerald-100 tabular-nums">
            {metrics.approved}
          </div>
        </Card>
      </div>

      {/* Market Filter + Reset Button Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={marketFilter} onValueChange={setMarketFilter}>
          <SelectTrigger className="h-9 w-[170px]">
            <SelectValue placeholder="Market" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Markets</SelectItem>
            {markets.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <FilterReset
          active={marketFilter !== "all" || cardFilter !== "all"}
          onReset={() => {
            setMarketFilter("all");
            setCardFilter("all");
          }}
        />
      </div>

      {/* Standard DataTable with only the 5 requested columns */}
      <DataTable
        rows={filteredRequests}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Search by Store Name, Market, Requested By, or Status..."
        onRowClick={(r) => {
          setSelectedDetail(r);
          setIsEditingReport(false);
        }}
      />
    </div>
  );
}
