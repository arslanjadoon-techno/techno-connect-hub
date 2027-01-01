import { useMemo, useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/data-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  DollarSign,
  TrendingUp,
  Boxes,
  Wallet,
  Loader2,
  Calendar,
  Layers,
  ShoppingBag,
  Download,
} from "lucide-react";
import { FilterReset } from "@/components/filter-reset";
import { exportToExcel } from "@/lib/excel-export";
import { businessDateOfSnapshot, latestBusinessDate, snapshotDateFor } from "@/lib/businessDate";
import {
  commissionService,
  type CommissionRow,
  type CommissionMarket,
} from "@/services/portals/commission";

type SortDir = "asc" | "desc" | null;
type Row = CommissionRow;

const MRC_KEYS = [
  "5",
  "10",
  "15",
  "20",
  "24",
  "25",
  "26",
  "30",
  "35",
  "40",
  "45",
  "48",
  "50",
  "55",
  "60",
  "65",
  "75",
];

const WEB_KEYS: Array<{ k: string; label: string }> = [
  { k: "l40", label: "<40" },
  { k: "e40", label: "40" },
  { k: "e45", label: "45" },
  { k: "e48", label: "48" },
  { k: "e50", label: "50" },
  { k: "e55", label: "55" },
  { k: "e60", label: "60" },
  { k: "e65", label: "65" },
  { k: "e75", label: "75" },
];

// Daily: the COMMISSION column shows Final Commission After Deduction (Commission + Contest - Write-Ups)
function shownCommission(r: Row, isDaily: boolean): number | null | undefined {
  if (!isDaily) return r.commission;
  return ((r as Record<string, unknown>).final_Commission as number | undefined) ?? r.commission;
}

// Daily: BOX COMMISSION includes HSI Commission, like the team sheet (HSI also keeps its own column)
function shownBoxCommission(r: Row, isDaily: boolean): number | null | undefined {
  if (!isDaily) return r.box_Commission;
  if (r.box_Commission == null && r.hsI_Commission == null) return r.box_Commission;
  return Math.round(((r.box_Commission ?? 0) + (r.hsI_Commission ?? 0)) * 100) / 100;
}

function useSortable(rows: Row[], isDaily = false) {
  const [sortKey, setSortKey] = useState<"employee_Name" | "commission" | null>(null);
  const [dir, setDir] = useState<SortDir>(null);

  const cycle = (k: "employee_Name" | "commission") => {
    if (sortKey !== k) {
      setSortKey(k);
      setDir("asc");
      return;
    }
    if (dir === "asc") {
      setDir("desc");
      return;
    }
    if (dir === "desc") {
      setSortKey(null);
      setDir(null);
      return;
    }
    setDir("asc");
  };

  const sorted = useMemo(() => {
    if (!sortKey || !dir) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const av: any = (sortKey === "commission" ? shownCommission(a, isDaily) : a[sortKey]) ?? 0;
      const bv: any = (sortKey === "commission" ? shownCommission(b, isDaily) : b[sortKey]) ?? 0;
      if (av < bv) return dir === "asc" ? -1 : 1;
      if (av > bv) return dir === "asc" ? 1 : -1;
      return 0;
    });
    return copy;
  }, [rows, sortKey, dir, isDaily]);

  const indicator = (k: "employee_Name" | "commission") => {
    if (sortKey !== k) return <ArrowUpDown className="inline h-3 w-3 opacity-50" />;
    if (dir === "asc") return <ArrowUp className="inline h-3 w-3" />;
    if (dir === "desc") return <ArrowDown className="inline h-3 w-3" />;
    return <ArrowUpDown className="inline h-3 w-3 opacity-50" />;
  };

  return { sorted, cycle, indicator };
}

function SortableHeader({
  label,
  onClick,
  indicator,
}: {
  label: string;
  onClick: () => void;
  indicator: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 font-semibold hover:text-primary"
    >
      {label} {indicator}
    </button>
  );
}

const extractHierarchyName = (list: unknown, singular: unknown, fallback?: unknown): string => {
  if (Array.isArray(list) && list.length > 0) {
    const first = list[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (
      first &&
      typeof first === "object" &&
      typeof (first as { name?: unknown }).name === "string"
    ) {
      const name = (first as { name: string }).name.trim();
      if (name) return name;
    }
  }
  if (
    singular &&
    typeof singular === "object" &&
    typeof (singular as { name?: unknown }).name === "string"
  ) {
    const name = (singular as { name: string }).name.trim();
    if (name) return name;
  }
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim();
  return "";
};

// Daily Commission dates: the page always works with the business (sales) date in Houston time.
// A row from the daily API carries its snapshot date (created_at); it is moved to its business date
// once, right after loading, so every view shows the same snapshot under the same date.
const toSalesDateRow = (row: Row): Row => {
  if (!row.year || !row.month || !row.day) return row;
  const stored = `${row.year}-${String(row.month).padStart(2, "0")}-${String(row.day).padStart(2, "0")}`;
  const [year, month, day] = businessDateOfSnapshot(stored).split("-").map(Number);
  return { ...row, year, month, day };
};

// "legacy" = My Commission page, "daily" = Daily Commission page (both use GetDailyCommission)
type CommissionSource = "legacy" | "daily";

// Daily summary shows only eligible employees: Eligible is "Yes" / "YES" / "No" from v_final_summary.
// No, null, blank or a missing value is not eligible. Display filter only - amounts are not changed.
const isEligible = (row: Row): boolean =>
  String((row as Record<string, unknown>).eligible ?? "").trim().toLowerCase() === "yes";

// Daily API page size large enough for one day of every market (about 1,000 rows)
const DAILY_FETCH_SIZE = 5000;

// Loads every summary row of one sales date (all pages), keeps the eligible ones and dates them by sales date
async function fetchEligibleDailyRows(params: {
  salesDate: string;
  market?: string;
  search?: string;
}): Promise<Row[]> {
  const stored = snapshotDateFor(params.salesDate);
  const all: Row[] = [];
  for (let page = 1; ; page++) {
    const res = await commissionService.getDailyCommission({
      fromDate: stored,
      toDate: stored,
      market: params.market,
      search: params.search,
      page,
      pageSize: DAILY_FETCH_SIZE,
    });
    all.push(...(res.data as Row[]));
    if (res.data.length < DAILY_FETCH_SIZE || all.length >= res.totalRecords) break;
  }
  return all.filter(isEligible).map(toSalesDateRow);
}

export default function CommissionPage({ source = "legacy" }: { source?: CommissionSource }) {
  const isDaily = source === "daily";
  // Check user role & extract NTID accurately from stored session (supports email, ntid, or username)
  const userAuthInfo = useMemo(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem("user") : null;
      if (raw) {
        const u = JSON.parse(raw);
        const accessList = Array.isArray(u?.portalAccess) ? u.portalAccess : [];
        const commissionAccess = accessList.find(
          (p: any) => p?.portalName?.toLowerCase() === "commission",
        );
        const rawRole = (
          commissionAccess?.roleName ||
          u?.role?.name ||
          u?.roleName ||
          u?.role ||
          "user"
        )
          .trim()
          .toLowerCase()
          .replace(/[\s_-]/g, "");

        const isAdmin = rawRole.includes("admin");
        const isStateManager = rawRole.includes("statemanager");
        const isMarketManager = rawRole.includes("marketmanager");
        const isDistrictManager = rawRole.includes("districtmanager");

        const isManagerOrAdmin = isAdmin || isStateManager || isMarketManager || isDistrictManager;

        const stateName = extractHierarchyName(u?.states, u?.state, u?.stateName);
        const marketName = extractHierarchyName(u?.markets, u?.market, u?.marketName);
        const districtName = extractHierarchyName(u?.districts, u?.district, u?.districtName);

        // Accurately extract NTID: Check u.ntid, or if u.email contains it (e.g., "IVQ44285" or "IVQ44285@domain.com"), or u.username
        let ntid = (u?.ntid || u?.empCode || "").trim();
        if (!ntid && u?.email) {
          const emailVal = String(u.email).trim();
          ntid = emailVal.includes("@") ? emailVal.split("@")[0].trim() : emailVal;
        }
        if (!ntid && u?.username) {
          const usernameVal = String(u.username).trim();
          ntid = usernameVal.includes("@") ? usernameVal.split("@")[0].trim() : usernameVal;
        }

        const fullName = (u?.fullName || `${u?.firstName || ""} ${u?.lastName || ""}`).trim();
        return {
          isManagerOrAdmin,
          isAdmin,
          isStateManager,
          isMarketManager,
          isDistrictManager,
          stateName,
          marketName,
          districtName,
          roleName: rawRole,
          ntid,
          fullName,
          rawUser: u,
        };
      }
    } catch (e) {
      console.error("Error reading user auth in CommissionPage:", e);
    }
    return {
      isManagerOrAdmin: false,
      isAdmin: false,
      isStateManager: false,
      isMarketManager: false,
      isDistrictManager: false,
      stateName: "",
      marketName: "",
      districtName: "",
      roleName: "user",
      ntid: "",
      fullName: "",
      rawUser: null,
    };
  }, []);

  const isManagerOrAdmin = userAuthInfo.isManagerOrAdmin;
  const showMarketFilter = userAuthInfo.isAdmin || userAuthInfo.isStateManager;

  // Manager/Admin state
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [marketsList, setMarketsList] = useState<CommissionMarket[]>([]);
  const [marketsLoading, setMarketsLoading] = useState<boolean>(false);

  // Single User State
  const [userRows, setUserRows] = useState<Row[]>([]);
  const [userLoading, setUserLoading] = useState<boolean>(true);

  // All views now read Daily Commission snapshots and open on the latest business date in Houston time.
  const DEFAULT_DATE = useMemo(() => latestBusinessDate(), []);
  const [selectedDate, setSelectedDate] = useState<string>(DEFAULT_DATE);
  const [selectedMarket, setSelectedMarket] = useState<string>("all");

  // Server pagination states (for manager/admin table)
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(100);

  // Search runs on the server across all pages; searchTerm is the debounced value
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [paginationInfo, setPaginationInfo] = useState<{
    totalRecords: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  }>({
    totalRecords: 0,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });

  // Selected employee for detail modal breakdown (in Manager/Admin view)
  const [selectedEmployee, setSelectedEmployee] = useState<Row | null>(null);

  // Load markets only for roles that can see the market filter (admin & state manager)
  useEffect(() => {
    if (!showMarketFilter) return;
    let active = true;
    const fetchMarkets = async () => {
      try {
        setMarketsLoading(true);
        const data = await commissionService.getMarkets();
        if (active) {
          setMarketsList(data);
        }
      } catch (error) {
        console.error("Error fetching markets:", error);
      } finally {
        if (active) setMarketsLoading(false);
      }
    };
    fetchMarkets();
    return () => {
      active = false;
    };
  }, [showMarketFilter]);

  // Daily loads the whole day once and pages on the client, so page / size changes do not refetch it
  const fetchPage = isDaily ? 1 : page;
  const fetchPageSize = isDaily ? 0 : pageSize;

  // Fetch paginated commission data for Manager/Admin
  const fetchManagerCommissionData = useCallback(async () => {
    if (!selectedDate || !isManagerOrAdmin) return;
    try {
      setLoading(true);
      // Daily: every row of the date / market / search is loaded, only Eligible = Yes is kept,
      // and the table pages through those rows; total records count the eligible rows
      if (isDaily) {
        const eligibleRows = await fetchEligibleDailyRows({
          salesDate: selectedDate,
          market: selectedMarket !== "all" ? selectedMarket : undefined,
          search: searchTerm || undefined,
        });
        setRows(eligibleRows);
        setPaginationInfo({
          totalRecords: eligibleRows.length,
          totalPages: Math.max(1, Math.ceil(eligibleRows.length / pageSize)),
          hasPreviousPage: false,
          hasNextPage: false,
        });
        return;
      }

      const storedDate = snapshotDateFor(selectedDate);
      let stateFilter: string | undefined;
      let marketFilter: string | undefined;
      let districtFilter: string | undefined;

      if (userAuthInfo.isAdmin) {
        // Admin receives unrestricted results unless a market is explicitly chosen from the filter.
        marketFilter = selectedMarket !== "all" ? selectedMarket : undefined;
      } else if (userAuthInfo.isStateManager) {
        if (!userAuthInfo.stateName) {
          setRows([]);
          setPaginationInfo({
            totalRecords: 0,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          });
          return;
        }
        stateFilter = userAuthInfo.stateName;
        marketFilter = selectedMarket !== "all" ? selectedMarket : undefined;
      } else if (userAuthInfo.isMarketManager) {
        if (!userAuthInfo.marketName) {
          setRows([]);
          setPaginationInfo({
            totalRecords: 0,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          });
          return;
        }
        marketFilter = userAuthInfo.marketName;
      } else if (userAuthInfo.isDistrictManager) {
        if (!userAuthInfo.districtName) {
          setRows([]);
          setPaginationInfo({
            totalRecords: 0,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          });
          return;
        }
        districtFilter = userAuthInfo.districtName;
      }

      const res = await commissionService.getDailyCommission({
        fromDate: storedDate,
        toDate: storedDate,
        page: fetchPage,
        pageSize: fetchPageSize,
        state: stateFilter,
        market: marketFilter,
        district: districtFilter,
      });

      setRows((res.data as Row[]).map(toSalesDateRow));
      setPaginationInfo({
        totalRecords: res.totalRecords,
        totalPages: res.totalPages,
        hasPreviousPage: res.hasPreviousPage,
        hasNextPage: res.hasNextPage,
      });
    } catch (error) {
      console.error("Error fetching paginated commission data:", error);
      setRows([]);
      setPaginationInfo({
        totalRecords: 0,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      });
    } finally {
      setLoading(false);
    }
    // pageSize is read only for the daily page count, which the table recomputes itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedDate,
    selectedMarket,
    fetchPage,
    fetchPageSize,
    searchTerm,
    isManagerOrAdmin,
    isDaily,
    userAuthInfo.isAdmin,
    userAuthInfo.isStateManager,
    userAuthInfo.isMarketManager,
    userAuthInfo.isDistrictManager,
    userAuthInfo.stateName,
    userAuthInfo.marketName,
    userAuthInfo.districtName,
  ]);

  // Fetch single employee commission data for standard User by their NTID (without OTP)
  const fetchUserCommissionData = useCallback(async () => {
    if (isManagerOrAdmin) return;
    const ntidToFetch = userAuthInfo.ntid;
    if (!ntidToFetch) {
      setUserRows([]);
      setUserLoading(false);
      return;
    }
    try {
      setUserLoading(true);
      const res = await commissionService.getDailyCommission({
        fromDate: "2000-01-01",
        toDate: "2100-12-31",
        page: 1,
        pageSize: 10000,
        search: ntidToFetch,
      });
      // Same business date as the manager view: each snapshot is shown one day before its created_at date
      setUserRows(Array.isArray(res.data) ? (res.data as CommissionRow[]).map(toSalesDateRow) : []);
    } catch (error) {
      console.error("Error fetching user commission:", error);
      setUserRows([]);
    } finally {
      setUserLoading(false);
    }
  }, [isManagerOrAdmin, userAuthInfo.ntid]);

  useEffect(() => {
    if (isManagerOrAdmin) {
      fetchManagerCommissionData();
    } else {
      fetchUserCommissionData();
    }
  }, [isManagerOrAdmin, fetchManagerCommissionData, fetchUserCommissionData]);

  // Download all records of the selected date & market as Excel
  const [exporting, setExporting] = useState<boolean>(false);
  const onExport = async () => {
    try {
      setExporting(true);
      // Same rows as the summary: every eligible employee of the date and market
      const eligibleRows = await fetchEligibleDailyRows({
        salesDate: selectedDate,
        market: selectedMarket !== "all" ? selectedMarket : undefined,
      });
      // Every column of the Detailed Overview, in the same order; amounts stay numbers so Excel can sum them
      const columns: { key: string; header: string; field: string }[] = [
        { key: "market", header: "Market", field: "market" },
        { key: "ntid", header: "NTID", field: "ntid" },
        { key: "name", header: "Employee Name", field: "employee_Name" },
        { key: "eligible", header: "Eligible", field: "eligible" },
        { key: "commission", header: "Sales Points", field: "commission" },
        { key: "totalBox", header: "Total Box", field: "total_Box" },
        { key: "boxCommission", header: "Box Sales Points", field: "box_Commission" },
        { key: "accSales", header: "Acc Sales", field: "acc_Sales" },
        { key: "accCommission", header: "Acc Sales Points", field: "acc_Commission" },
        { key: "retention95", header: "95 Day Retention", field: "retention_95" },
        { key: "bridge", header: "Activation Retention Bridge", field: "activation_Bridge" },
        { key: "vasCommission", header: "VAS Sales Points", field: "vaS_Commission" },
        ...MRC_KEYS.map((k) => ({ key: `mrc${k}`, header: `${k} MRC`, field: `mrc_${k}` })),
        { key: "promo10", header: "PROMO10", field: "promo10" },
        { key: "web40", header: "40L1WEB", field: "web_40L1" },
        ...WEB_KEYS.map((w) => ({
          key: `upg${w.k}`,
          header: `Upg ${w.label}`,
          field: w.k === "l40" ? "upg_Lt40" : `upg_${w.label}`,
        })),
        { key: "hsi", header: "HSI", field: "hsi" },
        { key: "hsiCommission", header: "HSI Sales Points", field: "hsI_Commission" },
        { key: "promo10Commission", header: "PROMO10 Sales Points", field: "promo10_Commission" },
        { key: "writeUps", header: "Write-Ups Retractors", field: "write_Ups" },
        { key: "otherSpiff", header: "Other Spiff", field: "other_Spiff" },
        { key: "contest", header: "Contest", field: "contest" },
        { key: "affirmCount", header: "Affirm Count", field: "affirm_Count" },
        { key: "affirmCommission", header: "Affirm Sales Points", field: "affirm_Commission" },
        { key: "finalCommission", header: "Final Sales Points After Deduction", field: "final_Commission" },
      ];
      const data = eligibleRows.map((r) => {
        const row = r as Row & Record<string, unknown>;
        const out: Record<string, unknown> = { date: selectedDate };
        for (const c of columns) out[c.key] = row[c.field] ?? "";
        out.boxCommission = shownBoxCommission(r, true) ?? "";
        return out;
      });
      exportToExcel(
        data,
        ["date", ...columns.map((c) => c.key)],
        { date: "Date", ...Object.fromEntries(columns.map((c) => [c.key, c.header])) },
        { sheetName: "Sales Points", fileName: `Sales_Points_${selectedDate}` },
      );
    } catch (error) {
      console.error("Error exporting sales points:", error);
    } finally {
      setExporting(false);
    }
  };

  // Handle filter changes (resets page to 1)
  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    setPage(1);
  };

  const handleMarketChange = (newMarket: string) => {
    setSelectedMarket(newMarket);
    setPage(1);
  };

  // Daily (not searching): the current page of the eligible rows, like a server page;
  // while searching the table gets every match and pages through them itself
  const pageRows = useMemo(
    () => (isDaily && !searchTerm ? rows.slice((page - 1) * pageSize, page * pageSize) : rows),
    [isDaily, searchTerm, rows, page, pageSize],
  );
  const summary = useSortable(pageRows, isDaily);
  const detail = useSortable(pageRows, isDaily);

  const formatCurrency = (val: number | null | undefined): string => {
    return `$${(val ?? 0).toFixed(2)}`;
  };

  // null/undefined -> empty cell; real 0 stays "0"
  const num = (r: Row, key: string): number | string => {
    const v = (r as Record<string, unknown>)[key];
    return v === null || v === undefined ? "" : (v as number);
  };

  // null/undefined -> empty cell; real 0 stays "$0.00"
  const money = (r: Row, key: string): string => {
    const v = (r as Record<string, unknown>)[key];
    return v === null || v === undefined ? "" : `$${(v as number).toFixed(2)}`;
  };

  const text = (r: Row, key: string): string => {
    const v = (r as Record<string, unknown>)[key];
    if (v === null || v === undefined) return "";
    const s = String(v).trim();
    return s.toLowerCase() === "null" || s.toLowerCase() === "undefined" ? "" : s;
  };

  // Find record for the selected date for single User Dashboard
  const currentSelectedUserRow = useMemo(() => {
    if (!userRows.length || !selectedDate) return null;
    const [selYear, selMonth, selDay] = selectedDate.split("-").map(Number);
    const match = userRows.find(
      (r) => r.year === selYear && r.month === selMonth && r.day === selDay,
    );
    return match || null;
  }, [userRows, selectedDate]);

  // Group available dates by month (newest month and newest date first) for the dropdown
  const availableDatesByMonth = useMemo(() => {
    if (!userRows.length) return [];
    const monthFormatter = new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    const seenDates = new Set<string>();
    const groups = new Map<
      string,
      { monthKey: string; label: string; items: Array<{ date: string; commission: number }> }
    >();

    for (const r of userRows) {
      if (!r.year || !r.month || !r.day) continue;
      const monthKey = `${r.year}-${String(r.month).padStart(2, "0")}`;
      const dateStr = `${monthKey}-${String(r.day).padStart(2, "0")}`;
      if (seenDates.has(dateStr)) continue;
      seenDates.add(dateStr);

      let group = groups.get(monthKey);
      if (!group) {
        const label = monthFormatter.format(new Date(Date.UTC(r.year, r.month - 1, 1)));
        group = { monthKey, label, items: [] };
        groups.set(monthKey, group);
      }
      group.items.push({ date: dateStr, commission: r.commission ?? 0 });
    }

    return Array.from(groups.values())
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map((group) => ({
        ...group,
        items: group.items.sort((a, b) => b.date.localeCompare(a.date)),
      }));
  }, [userRows]);

  // Aggregated MTD Stats for single User
  const userMtdStats = useMemo(() => {
    if (!userRows.length) {
      return { totalCommission: 0, totalBoxes: 0, totalBoxCommission: 0, activeDays: 0 };
    }
    const totalCommission = userRows.reduce((acc, r) => acc + (r.commission ?? 0), 0);
    const totalBoxes = userRows.reduce((acc, r) => acc + (r.total_Box ?? 0), 0);
    const totalBoxCommission = userRows.reduce((acc, r) => acc + (r.box_Commission ?? 0), 0);
    return {
      totalCommission,
      totalBoxes,
      totalBoxCommission,
      activeDays: userRows.length,
    };
  }, [userRows]);

  const summaryCols: Column<Row>[] = [
    { key: "ntid", header: "NTID", accessor: (r) => r.ntid ?? "-", searchValue: (r) => r.ntid },
    { key: "market", header: "MARKET", accessor: (r) => r.market ?? "-" },
    {
      key: "name",
      header: (
        <SortableHeader
          label="EMPLOYEE NAME"
          onClick={() => summary.cycle("employee_Name")}
          indicator={summary.indicator("employee_Name")}
        />
      ),
      accessor: (r) => r.employee_Name ?? "-",
      searchValue: (r) => r.employee_Name,
    },
    {
      key: "date",
      header: "DATE",
      accessor: (r) =>
        `${r.year ?? 0}-${String(r.month ?? 0).padStart(2, "0")}-${String(r.day ?? 0).padStart(2, "0")}`,
    },
    {
      key: "comm",
      header: (
        <SortableHeader
          label="SALES POINTS"
          onClick={() => summary.cycle("commission")}
          indicator={summary.indicator("commission")}
        />
      ),
      accessor: (r) => formatCurrency(shownCommission(r, isDaily)),
    },
    { key: "box", header: "BOX SALES POINTS", accessor: (r) => formatCurrency(shownBoxCommission(r, isDaily)) },
    { key: "acc", header: "ACC SALES POINTS", accessor: (r) => formatCurrency(r.acc_Commission ?? r.acc_Sales) },
    { key: "vas", header: "VAS SALES POINTS", accessor: (r) => formatCurrency(r.vaS_Commission) },
    ...(isDaily
      ? [
          // Daily API sends write_Ups (the legacy API used write_Ups_Chargebacks)
          { key: "wuc", header: "WRITE-UPS RETRACTORS", accessor: (r: Row) => money(r, "write_Ups") || "$0.00" },
          { key: "spiff", header: "OTHER SPIFF", accessor: (r: Row) => formatCurrency(r.other_Spiff) },
          // "-" on snapshots saved before Affirm was added
          { key: "affirm", header: "AFFIRM", accessor: (r: Row) => money(r, "affirm_Commission") || "-" },
          { key: "contest", header: "CONTEST", accessor: (r: Row) => formatCurrency(r.contest) },
        ]
      : [{ key: "contest", header: "CONTEST", accessor: (r: Row) => formatCurrency(r.contest) }]),
  ];

  const detailCols: Column<Row>[] = [
    { key: "ntid", header: "NTID", accessor: (r) => r.ntid ?? "-", searchValue: (r) => r.ntid },
    { key: "market", header: "MARKET", accessor: (r) => r.market ?? "-" },
    {
      key: "name",
      header: (
        <SortableHeader
          label="EMPLOYEE NAME"
          onClick={() => detail.cycle("employee_Name")}
          indicator={detail.indicator("employee_Name")}
        />
      ),
      accessor: (r) => r.employee_Name ?? "-",
      searchValue: (r) => r.employee_Name,
    },
    {
      key: "date",
      header: "DATE",
      accessor: (r) =>
        `${r.year ?? 0}-${String(r.month ?? 0).padStart(2, "0")}-${String(r.day ?? 0).padStart(2, "0")}`,
    },
    {
      key: "comm",
      header: (
        <SortableHeader
          label="SALES POINTS"
          onClick={() => detail.cycle("commission")}
          indicator={detail.indicator("commission")}
        />
      ),
      accessor: (r) => formatCurrency(shownCommission(r, isDaily)),
    },
    { key: "boxC", header: "BOX SALES POINTS", accessor: (r) => formatCurrency(r.box_Commission) },
    { key: "plan0", header: "0$ PLAN", accessor: (r) => num(r, "_0_Plan") },
    ...MRC_KEYS.map((k) => ({
      key: `mrc${k}`,
      header: `${k} MRC`,
      accessor: (r: Row) =>
        ((r as Record<string, unknown>)[`mrc_${k}`] as number | undefined) ??
        ((r as Record<string, unknown>)[`_${k}_MRC`] as number | undefined) ??
        0,
    })),
    { key: "flex50", header: "FLEX 50", accessor: (r) => num(r, "flex_50") },
    { key: "flex60", header: "FLEX 60", accessor: (r) => num(r, "flex_60") },
    { key: "flex70", header: "FLEX 70", accessor: (r) => num(r, "flex_70") },
    { key: "migration", header: "MIGRATION", accessor: (r) => num(r, "migration") },
    { key: "smartride", header: "SMARTRIDE & WATCH", accessor: (r) => num(r, "smartride_Watch") },
    { key: "tab2", header: "TAB 2", accessor: (r) => num(r, "tab_2") },
    { key: "tab10", header: "TAB 10", accessor: (r) => num(r, "tab_10") },
    { key: "tab15", header: "TAB 15", accessor: (r) => num(r, "tab_15") },
    { key: "tab20", header: "TAB 20", accessor: (r) => num(r, "tab_20") },
    { key: "tab25", header: "TAB 25", accessor: (r) => num(r, "tab_25") },
    { key: "tab30", header: "TAB 30", accessor: (r) => num(r, "tab_30") },
    { key: "totAct", header: "TOTAL ACTIVATION", accessor: (r) => num(r, "total_Activation") },
    { key: "actComm", header: "ACTIVATION SALES POINTS", accessor: (r) => money(r, "activation_Commission") },
    { key: "react", header: "REACTIVATION", accessor: (r) => num(r, "reactivation") },
    { key: "reactComm", header: "REACTIVATION SALES POINTS", accessor: (r) => money(r, "reactivation_Commission") },
    { key: "actRetPct", header: "95 DAY'S ACTIVATION RETENTION %", accessor: (r) => num(r, "activation_Retention_Percentage") },
    { key: "upgrade", header: "UPGRADE", accessor: (r) => num(r, "upgrade") },
    { key: "upgradeComm", header: "UPGRADE SALES POINTS", accessor: (r) => money(r, "upgrade_Commission") },
    { key: "byod", header: "BYOD UPGRADE", accessor: (r) => num(r, "byoD_Upgrade") },
    { key: "byodComm", header: "BYOD UPGRADE SALES POINTS", accessor: (r) => money(r, "byoD_Upgrade_Commission") },
    { key: "hint", header: "HINT", accessor: (r) => num(r, "hint") },
    { key: "hintComm", header: "HINT EXPECTED SALES POINTS", accessor: (r) => money(r, "hint_Expected_Commission") },
    { key: "web40", header: "40L1WEB", accessor: (r) => num(r, "_40L1WEB") },
    { key: "web40spiff", header: "40L1WEB SPIFF", accessor: (r) => money(r, "_40L1WEB_Spiff") },
    { key: "vasMrc", header: "VAS MRC", accessor: (r) => num(r, "vaS_MRC") },
    { key: "vas", header: "VAS SALES POINTS", accessor: (r) => formatCurrency(r.vaS_Commission) },
    { key: "featRetPct", header: "95 DAY'S FEATURE RETENTION %", accessor: (r) => num(r, "feature_Retention_Percentage") },
    { key: "accS", header: "ACC SALES", accessor: (r) => num(r, "acc_Sales") },
    { key: "csat", header: "CSAT", accessor: (r) => num(r, "csat") },
    { key: "accComm", header: "ACC SALES POINTS", accessor: (r) => money(r, "acc_Commission") },
    {
      key: "wuc",
      header: "WRITE-UPS RETRACTORS",
      accessor: (r) =>
        formatCurrency(
          ((r as Record<string, unknown>).write_Ups as number | undefined) ??
            r.write_Ups_Chargebacks,
        ),
    },
    { key: "contest", header: "CONTEST PAYOUT", accessor: (r) => formatCurrency(r.contest) },
    { key: "affirm", header: "AFFIRM PAYOUT", accessor: (r) => money(r, "affirm_Payout") },
    { key: "promo10", header: "PROMO10", accessor: (r) => num(r, "promo10") },
    { key: "promo10Comm", header: "PROMO 10 EXPECTED SALES POINTS", accessor: (r) => money(r, "promo10_Expected_Commission") },
    { key: "finalBefore", header: "FINAL SALES POINTS BEFORE RETRACTORS", accessor: (r) => money(r, "final_Commission_Before_Chargebacks") },
    { key: "eligible", header: "ELIGIBILITY", accessor: (r) => num(r, "eligible") },
    { key: "comments", header: "COMMENTS", accessor: (r) => text(r, "comments") },
    { key: "referral", header: "REFERRAL BONUS (EXCL. SALES POINTS)", accessor: (r) => money(r, "referral_Bonus_NonCommissionable") },
  ];

  const dailyDetailCols: Column<Row>[] = [
    ...detailCols.slice(0, 5),
    { key: "totalBox", header: "TOTAL BOX", accessor: (r) => r.total_Box ?? 0 },
    { key: "boxC", header: "BOX SALES POINTS", accessor: (r) => formatCurrency(shownBoxCommission(r, true)) },
    { key: "accS", header: "ACC SALES", accessor: (r) => formatCurrency(r.acc_Sales) },
    { key: "accComm", header: "ACC SALES POINTS", accessor: (r) => formatCurrency(r.acc_Commission) },
    { key: "ret95", header: "95 DAY RETENTION", accessor: (r) => num(r, "retention_95") || 0 },
    { key: "bridge", header: "ACTIVATION RETENTION BRIDGE", accessor: (r) => money(r, "activation_Bridge") || "$0.00" },
    { key: "vas", header: "VAS SALES POINTS", accessor: (r) => formatCurrency(r.vaS_Commission) },
    ...MRC_KEYS.map((k) => ({ key: `mrc${k}`, header: `${k} MRC`, accessor: (r: Row) => num(r, `mrc_${k}`) || 0 })),
    { key: "promo10", header: "PROMO10", accessor: (r) => num(r, "promo10") || 0 },
    { key: "web40", header: "40L1WEB", accessor: (r) => num(r, "web_40L1") || 0 },
    ...WEB_KEYS.map((w) => ({ key: `upg${w.k}`, header: `UPG ${w.label}`, accessor: (r: Row) => num(r, w.k === "l40" ? "upg_Lt40" : `upg_${w.label}`) || 0 })),
    { key: "hsi", header: "HSI", accessor: (r) => r.hsi ?? 0 },
    { key: "hsiComm", header: "HSI SALES POINTS", accessor: (r) => formatCurrency(r.hsI_Commission) },
    { key: "promo10Comm", header: "PROMO10 SALES POINTS", accessor: (r) => money(r, "promo10_Commission") || "$0.00" },
    { key: "wuc", header: "WRITE-UPS RETRACTORS", accessor: (r) => money(r, "write_Ups") || "$0.00" },
    { key: "spiff", header: "OTHER SPIFF", accessor: (r) => money(r, "other_Spiff") || "$0.00" },
    { key: "affirmCount", header: "AFFIRM COUNT", accessor: (r) => num(r, "affirm_Count") === "" ? "-" : num(r, "affirm_Count") },
    { key: "affirmComm", header: "AFFIRM SALES POINTS", accessor: (r) => money(r, "affirm_Commission") || "-" },
    { key: "contest", header: "CONTEST", accessor: (r) => money(r, "contest") || "$0.00" },
    { key: "final", header: "FINAL SALES POINTS AFTER DEDUCTION", accessor: (r) => money(r, "final_Commission") || "$0.00" },
    { key: "eligible", header: "ELIGIBLE", accessor: (r) => text(r, "eligible") },
  ];

  const visibleMarkets = useMemo(() => {
    if (userAuthInfo.isStateManager && userAuthInfo.stateName) {
      const targetState = userAuthInfo.stateName.toLowerCase();
      const filtered = marketsList.filter(
        (m) => m.state?.name?.trim().toLowerCase() === targetState,
      );
      return filtered.length > 0 ? filtered : marketsList;
    }
    return marketsList;
  }, [marketsList, userAuthInfo.isStateManager, userAuthInfo.stateName]);

  const filtersActive =
    selectedDate !== DEFAULT_DATE || (showMarketFilter && selectedMarket !== "all");

  const resetFilters = () => {
    setSelectedDate(DEFAULT_DATE);
    setSelectedMarket("all");
    setPage(1);
  };

  // -------------------------------------------------------------
  // VIEW 1: REGULAR USER VIEW (SINGLE EMPLOYEE DASHBOARD)
  // -------------------------------------------------------------
  if (!isManagerOrAdmin) {
    return (
      <div className="w-full space-y-6 animate-fade-in pb-8">
        {/* Top Header & Date Filter (Market Filter is hidden for single user) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight flex items-center gap-2">
              <span>My Sales Points</span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                Personal Dashboard
              </span>
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Detailed performance metrics, daily earnings, and sales mix overview.
            </p>
          </div>

          {/* Date Picker Bar */}
          <div className="flex items-center gap-2 bg-card p-2 rounded-lg border shadow-xs">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground ml-1" />
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-[155px] h-8 text-xs font-mono"
              />
            </div>
            {selectedDate !== DEFAULT_DATE && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-8 text-xs px-2 text-muted-foreground hover:text-foreground"
              >
                Latest
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchUserCommissionData()}
              disabled={userLoading}
              className="h-8 text-xs px-2.5"
            >
              {userLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Refresh"}
            </Button>
          </div>
        </div>

        {/* Loading State */}
        {userLoading ? (
          <Card className="p-16 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">
              Loading your sales points data...
            </p>
          </Card>
        ) : (
          <>
            {/* Selected Date Summary Metric Cards (Shows exact selected date values or $0.00 / 0 if no record) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card className="p-4 border border-emerald-200/80 bg-emerald-50/90 dark:border-emerald-800/60 dark:bg-emerald-950/35 relative overflow-hidden shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-emerald-800/80 dark:text-emerald-200/80 flex items-center justify-between">
                  <span>Total Sales Points</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
                    <DollarSign className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold font-display text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(currentSelectedUserRow?.commission ?? 0)}
                </div>
                <p className="text-[11px] text-emerald-800/70 dark:text-emerald-200/70 mt-1">
                  {currentSelectedUserRow ? `For ${selectedDate}` : "No sales on this date"}
                </p>
              </Card>

              <Card className="p-4 border border-sky-200/80 bg-sky-50/90 dark:border-sky-800/60 dark:bg-sky-950/35 relative overflow-hidden shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-sky-800/80 dark:text-sky-200/80 flex items-center justify-between">
                  <span>Boxes Sold</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300">
                    <Boxes className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold font-display text-sky-700 dark:text-sky-300">
                  {currentSelectedUserRow?.total_Box ?? 0}
                </div>
                <p className="text-[11px] text-sky-800/70 dark:text-sky-200/70 mt-1">
                  Box Sales Points: {formatCurrency(currentSelectedUserRow?.box_Commission ?? 0)}
                </p>
              </Card>

              <Card className="p-4 border border-violet-200/80 bg-violet-50/90 dark:border-violet-800/60 dark:bg-violet-950/35 relative overflow-hidden shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-violet-800/80 dark:text-violet-200/80 flex items-center justify-between">
                  <span>Box Sales Points</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
                    <Wallet className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold font-display text-violet-700 dark:text-violet-300">
                  {formatCurrency(currentSelectedUserRow?.box_Commission ?? 0)}
                </div>
                <p className="text-[11px] text-violet-800/70 dark:text-violet-200/70 mt-1">
                  Base box payout
                </p>
              </Card>

              <Card className="p-4 border border-amber-200/80 bg-amber-50/90 dark:border-amber-800/60 dark:bg-amber-950/35 relative overflow-hidden shadow-xs">
                <div className="text-xs font-medium uppercase tracking-wider text-amber-800/80 dark:text-amber-200/80 flex items-center justify-between">
                  <span>Final After Deduction</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300">
                    <TrendingUp className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold font-display text-amber-700 dark:text-amber-300">
                  {formatCurrency(
                    currentSelectedUserRow?.final_Commission_After_Deduction ??
                      ((currentSelectedUserRow as Record<string, unknown> | null)
                        ?.final_Commission as number | undefined) ??
                      currentSelectedUserRow?.commission ??
                      0,
                  )}
                </div>
                <p className="text-[11px] text-amber-800/70 dark:text-amber-200/70 mt-1">
                  Net day earnings
                </p>
              </Card>
            </div>

            {/* Month-wise separate dropdowns (latest month first) */}
            {availableDatesByMonth.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 rounded-lg border bg-card/60 px-3.5 py-2.5 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground whitespace-nowrap mr-1">
                  <Calendar className="w-4 h-4 text-primary" />
                  <span>Month wise available Dates:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {availableDatesByMonth.map((group) => {
                    const isActiveMonth = group.items.some((item) => item.date === selectedDate);
                    return (
                      <Select
                        key={group.monthKey}
                        value={isActiveMonth ? selectedDate : ""}
                        onValueChange={(value) => {
                          if (value) setSelectedDate(value);
                        }}
                      >
                        <SelectTrigger
                          className={`h-9 min-w-[185px] w-auto gap-2 bg-background text-xs font-medium transition-colors ${
                            isActiveMonth
                              ? "border-primary/60 ring-1 ring-primary/20 text-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <SelectValue placeholder={`${group.label} (${group.items.length})`} />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          <div className="flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b mb-1">
                            <span>{group.label}</span>
                            <span className="font-normal normal-case">
                              {group.items.length} {group.items.length === 1 ? "day" : "days"}
                            </span>
                          </div>
                          {group.items.map((item) => (
                            <SelectItem key={item.date} value={item.date} className="text-xs font-mono">
                              <span className="inline-flex items-center gap-2">
                                <span className="font-medium text-foreground">{item.date}</span>
                                <span className="text-muted-foreground">
                                  ({formatCurrency(item.commission)})
                                </span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Main Daily Detail Dashboard View */}
            {currentSelectedUserRow ? (
              <UserCommissionDashboard
                row={currentSelectedUserRow}
                formatCurrency={formatCurrency}
                selectedDate={selectedDate}
                fallbackUser={{
                  fullName: userAuthInfo.fullName,
                  ntid: userAuthInfo.ntid,
                }}
                showKpiCards={false}
              />
            ) : (
              <Card className="p-12 text-center border-dashed">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground mb-3">
                  <Calendar className="w-6 h-6" />
                </div>
                <h3 className="font-semibold text-base">No record found for {selectedDate}</h3>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto mt-1">
                  You did not have any recorded sales or sales points on this date.
                </p>
                {userRows.length > 0 && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const first = userRows[0];
                        if (first) {
                          setSelectedDate(
                            `${first.year}-${String(first.month).padStart(2, "0")}-${String(first.day).padStart(2, "0")}`,
                          );
                        }
                      }}
                    >
                      View Latest Active Day
                    </Button>
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: MANAGER / ADMIN MULTI-EMPLOYEE TABLE VIEW
  // -------------------------------------------------------------
  const FilterBar = (
    <div className="flex flex-wrap items-end gap-3 w-full sm:w-auto">
      {/* Date Filter */}
      <div className="flex flex-col">
        <span className="text-xs font-medium text-muted-foreground mb-1">Date</span>
        <Input
          type="date"
          value={selectedDate}
          onChange={(e) => handleDateChange(e.target.value)}
          className="w-[170px] h-9 font-mono text-xs"
        />
      </div>

      {/* Markets Dropdown Filter (Visible only for Admins & State Managers) */}
      {showMarketFilter && (
        <div className="flex flex-col">
          <span className="text-xs font-medium text-muted-foreground mb-1">Market</span>
          <Select value={selectedMarket} onValueChange={handleMarketChange} disabled={marketsLoading}>
            <SelectTrigger className="w-[190px] h-9">
              <SelectValue placeholder={marketsLoading ? "Loading markets..." : "All Markets"} />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="all">All Markets</SelectItem>
              {visibleMarkets.map((m) => (
                <SelectItem key={m.id} value={m.name}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <FilterReset active={filtersActive} onReset={resetFilters} />
    </div>
  );

  // Server search across all pages is only on the daily commission API
  const dailySearchProps = isDaily
    ? {
        searchValue: searchQuery,
        onSearchChange: setSearchQuery,
        serverSearch: Boolean(searchTerm),
        isSearching: loading && Boolean(searchQuery.trim()),
      }
    : {};

  return (
    <Tabs defaultValue="summary" className="w-full space-y-5 animate-fade-in pb-8">
      {/* Top Line: Title & Subtitle + Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold">
            {isDaily ? "Daily Sales Points" : "Sales Points"}
          </h1>
          <p className="text-sm text-muted-foreground">
            View sales points breakdowns per market and employee.
          </p>
        </div>

        <TabsList className="self-start md:self-auto">
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="detailed">Detailed Overview</TabsTrigger>
        </TabsList>
      </div>

      {/* Second Line: filters + reset + stats */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card p-3 rounded-lg border">
        {FilterBar}

        <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium self-end lg:self-center">
          {loading ? (
            <span className="flex items-center gap-1.5 text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading records...
            </span>
          ) : (
            <span>
              Total records:{" "}
              <strong className="text-foreground font-semibold">
                {paginationInfo.totalRecords}
              </strong>
            </span>
          )}
          {isDaily && (
            <Button
              variant="outline"
              size="sm"
              onClick={onExport}
              disabled={exporting || loading || paginationInfo.totalRecords === 0}
              className="h-8 text-xs"
            >
              {exporting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="mr-1.5 h-3.5 w-3.5" />
              )}
              Export Excel
            </Button>
          )}
        </div>
      </div>

      <TabsContent value="summary" className="mt-2">
        <Card className="p-4">
          <DataTable<Row>
            rows={summary.sorted}
            columns={summaryCols}
            rowKey={(r, idx) => `${r.ntid}-${r.year}-${r.month}-${r.day}-${idx}`}
            rowCount={paginationInfo.totalRecords}
            page={page - 1}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
            pageSize={pageSize}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
            isLoading={loading}
            onRowClick={(row) => setSelectedEmployee(row)}
            {...dailySearchProps}
          />
        </Card>
      </TabsContent>

      <TabsContent value="detailed" className="mt-2">
        <Card className="p-4">
          <DataTable<Row>
            rows={detail.sorted}
            columns={isDaily ? dailyDetailCols : detailCols}
            rowKey={(r, idx) => `${r.ntid}-${r.year}-${r.month}-${r.day}-${idx}`}
            rowCount={paginationInfo.totalRecords}
            page={page - 1}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
            pageSize={pageSize}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
            isLoading={loading}
            onRowClick={(row) => setSelectedEmployee(row)}
            {...dailySearchProps}
          />
        </Card>
      </TabsContent>

      {/* Employee Detail Modal for Admin/Manager */}
      <Dialog
        open={Boolean(selectedEmployee)}
        onOpenChange={(open) => !open && setSelectedEmployee(null)}
      >
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Employee Sales Points Details</DialogTitle>
            <DialogDescription>
              Detailed breakdown of sales points, deductions, and sales mix.
            </DialogDescription>
          </DialogHeader>
          {selectedEmployee && (
            <UserCommissionDashboard row={selectedEmployee} formatCurrency={formatCurrency} isDaily={isDaily} />
          )}
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}

// -------------------------------------------------------------
// REUSABLE USER COMMISSION DASHBOARD COMPONENT
// -------------------------------------------------------------
function UserCommissionDashboard({
  row,
  formatCurrency,
  fallbackUser,
  showKpiCards = true,
  isDaily = false,
}: {
  row?: Row;
  isDaily?: boolean;
  formatCurrency: (v: number | null | undefined) => string;
  selectedDate?: string;
  fallbackUser?: { fullName?: string; ntid?: string };
  showKpiCards?: boolean;
}) {
  if (!row) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">
          No sales points record found for the selected date.
        </p>
      </Card>
    );
  }

  const displayName = row.employee_Name || fallbackUser?.fullName || "Employee";
  const displayNtid = row.ntid || fallbackUser?.ntid || "—";

  const kpis = [
    {
      label: "Total Sales Points",
      value: formatCurrency(row.commission),
      icon: DollarSign,
      highlight: true,
    },
    {
      label: "Final After Deduction",
      // legacy API: final_Commission_After_Deduction, daily API: final_Commission
      value: formatCurrency(
        row.final_Commission_After_Deduction ??
          ((row as Record<string, unknown>).final_Commission as number | undefined) ??
          row.commission,
      ),
      icon: TrendingUp,
    },
    { label: "Total Boxes Sold", value: String(row.total_Box ?? 0), icon: Boxes },
    { label: "Box Sales Points", value: formatCurrency(row.box_Commission), icon: Wallet },
  ];

  const record = row as Record<string, unknown>;
  const getNumber = (key: string, fallbackKey?: string): number => {
    const raw = record[key] ?? (fallbackKey ? record[fallbackKey] : undefined) ?? 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const dailyHidden = ["Activation / Retention (Bridge)", "Contest Earnings", "Write-ups / Retractors"];
  const writeUpsValue = getNumber("write_Ups", "write_Ups_Chargebacks");
  const finalCommissionValue =
    row.final_Commission_After_Deduction ??
    (record.final_Commission as number | undefined) ??
    row.commission;

  const uploadDateRaw = typeof record.upload_Date === "string" ? record.upload_Date.trim() : "";
  const formattedUploadDate = uploadDateRaw ? uploadDateRaw.slice(0, 10) : "";

  const breakdown = [
    { label: "Acc Sales", value: formatCurrency(row.acc_Sales), isCurrency: true },
    { label: "Acc Sales Points", value: formatCurrency(row.acc_Commission ?? row.acc_Sales), isCurrency: true },
    {
      label: "Activation / Retention (Bridge)",
      value: formatCurrency(row.activation_Retention_Commission),
      isCurrency: true,
    },
    { label: "95 Day Retention", value: String(getNumber("retention_95")), isCurrency: false },
    { label: "Activation Bridge", value: formatCurrency(getNumber("activation_Bridge")), isCurrency: true },
    { label: "VAS Sales Points", value: formatCurrency(row.vaS_Commission), isCurrency: true },
    { label: "HSI Units", value: String(getNumber("hsi")), isCurrency: false },
    { label: "HSI Sales Points", value: formatCurrency(row.hsI_Commission), isCurrency: true },
    { label: "PROMO10 Sales Points", value: formatCurrency(getNumber("promo10_Commission")), isCurrency: true },
    { label: "Other Spiff", value: formatCurrency(getNumber("other_Spiff")), isCurrency: true },
    {
      label: "Affirm Count",
      value: row.affirm_Count === null || row.affirm_Count === undefined ? "0" : String(row.affirm_Count),
      isCurrency: false,
    },
    {
      label: "Affirm Sales Points",
      value: formatCurrency(getNumber("affirm_Commission")),
      isCurrency: true,
    },
    { label: "Contest Earnings", value: formatCurrency(row.contest), isCurrency: true },
    {
      label: "Write-ups / Retractors",
      value: formatCurrency(writeUpsValue),
      isCurrency: true,
      negative: writeUpsValue > 0,
    },
  ].filter((b) => !isDaily || !dailyHidden.includes(b.label));

  const mrc = MRC_KEYS.map((k) => ({
    label: `${k} MRC`,
    value: getNumber(`mrc_${k}`, `_${k}_MRC`),
  }));

  const web = WEB_KEYS.map((w) => ({
    label: w.label,
    value: getNumber(w.k, w.k === "l40" ? "upg_Lt40" : `upg_${w.label}`),
  }));

  const promoAndWebFlags = [
    { label: "PROMO10", value: getNumber("promo10") },
    { label: "40L1WEB", value: getNumber("web_40L1") },
  ];

  const formattedRecordDate = `${row.year ?? 0}-${String(row.month ?? 0).padStart(2, "0")}-${String(row.day ?? 0).padStart(2, "0")}`;

  const sectionCardClass =
    "p-5 border border-slate-300/90 bg-slate-200/75 shadow-xs dark:border-slate-700/80 dark:bg-slate-800/70";
  const nonZeroTierBadgeClass =
    "rounded-lg border border-teal-400/80 bg-teal-100/90 px-3 py-1 text-xs font-mono font-semibold text-teal-800 shadow-xs dark:border-teal-500/60 dark:bg-teal-500/20 dark:text-teal-200";
  const zeroTierBadgeClass =
    "rounded-lg border border-slate-300/90 bg-white px-3 py-1 text-xs font-mono font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300";

  return (
    <div className="space-y-5">
      {/* Identity Banner */}
      <Card className="relative overflow-hidden p-5 border bg-card">
        <div
          className="pointer-events-none absolute inset-0 opacity-10"
          style={{ backgroundImage: "var(--gradient-primary)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-md"
              style={{ backgroundImage: "var(--gradient-primary)" }}
            >
              {displayName.trim().charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold">{displayName}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-medium">
                  {displayNtid}
                </span>
              </div>
              <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
                <span>
                  Market: <strong>{row.market ?? "—"}</strong>
                </span>
                <span>•</span>
                <span>
                  Date: <strong className="font-mono">{formattedRecordDate}</strong>
                </span>
                {formattedUploadDate && (
                  <>
                    <span>•</span>
                    <span>
                      Upload Date: <strong className="font-mono">{formattedUploadDate}</strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-xs text-muted-foreground block">Day Net Earnings</span>
              <span className="text-2xl font-black font-display text-primary">
                {formatCurrency(finalCommissionValue)}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI Cards Grid (Rendered only when showKpiCards is true) */}
      {showKpiCards && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((k) => (
            <Card
              key={k.label}
              className={`relative overflow-hidden p-5 transition hover:shadow-md border ${
                k.highlight ? "border-primary/40 bg-primary/5" : ""
              }`}
            >
              <div className="relative flex items-start justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {k.label}
                  </div>
                  <div className="mt-2 font-display text-2xl font-bold">{k.value}</div>
                </div>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl backdrop-blur ${
                    k.highlight
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <k.icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Two Columns: Commission Breakdown & Split Sales Mix Sections */}
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        {/* Left Column: Earnings Breakdown */}
        <Card className={sectionCardClass}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-primary" />
              <span>Earnings & Deductions</span>
            </h2>
            <span className="text-xs text-muted-foreground font-mono">Day Breakdown</span>
          </div>

          <div className="divide-y divide-slate-300/70 dark:divide-slate-700/70">
            {breakdown.map((b) => (
              <div key={b.label} className="flex items-center justify-between py-2 text-sm">
                <span className="text-muted-foreground">{b.label}</span>
                <span
                  className={`font-semibold font-mono ${
                    b.negative ? "text-destructive" : "text-foreground"
                  }`}
                >
                  {b.value}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Right Column: Three Separate Sections (MRC, Upgrade Sales, Promos) */}
        {!isDaily && (
          <div className="space-y-4">
            <Card className={`${sectionCardClass} space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Monthly Recurring Charge (MRC)</span>
                </h2>
                <div className="flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
                  <span>{mrc.reduce((acc, m) => acc + m.value, 0)} total</span>
                  <span>•</span>
                  <span>All tiers</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {mrc.map((m) => (
                  <span
                    key={m.label}
                    className={m.value > 0 ? nonZeroTierBadgeClass : zeroTierBadgeClass}
                  >
                    {m.label}: <strong>{m.value}</strong>
                  </span>
                ))}
              </div>
            </Card>

            <Card className={`${sectionCardClass} space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Upgrade Sales</span>
                </h2>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {web.reduce((acc, w) => acc + w.value, 0)} total
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {web.map((w) => (
                  <span
                    key={w.label}
                    className={w.value > 0 ? nonZeroTierBadgeClass : zeroTierBadgeClass}
                  >
                    {w.label}: <strong>{w.value}</strong>
                  </span>
                ))}
              </div>
            </Card>

            <Card className={`${sectionCardClass} space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Promos</span>
                </h2>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {promoAndWebFlags.reduce((acc, item) => acc + item.value, 0)} total
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {promoAndWebFlags.map((item) => (
                  <span
                    key={item.label}
                    className={item.value > 0 ? nonZeroTierBadgeClass : zeroTierBadgeClass}
                  >
                    {item.label}: <strong>{item.value}</strong>
                  </span>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
