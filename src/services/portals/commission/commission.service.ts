import {
  API_BASE_URL,
  COMMISSION_API_BASE_URL,
  COMMISSION_API_PATHS,
  LEASING_COMMISSION_API_BASE_URL,
  MARKET_API_PATHS,
} from "@/lib/config";
import { housesService, HousesService } from "./houses.service";
import type {
  CommissionRow,
  CommissionMarket,
  CommissionPaginationParams,
  CommissionPaginationResponse,
  GetEmployeeCommissionParams,
  GetAllCommissionParams,
  CommissionUserContext,
  CommissionDashboardData,
  CommissionDashboardResponse,
  GetCommissionDashboardParams,
} from "./types";

const DEFAULT_OTP = "123456";

/**
 * Commission Portal Service Class
 * Handles all API calls related to the Commission Portal.
 */
export class CommissionService {
  public readonly houses: HousesService = housesService;

  constructor(public readonly baseUrl: string = COMMISSION_API_BASE_URL) {}

  /**
   * Helper to build query parameter strings safely.
   */
  private buildQueryString(params: Record<string, string | number | undefined | null>): string {
    const parts: string[] = [];
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
    }
    return parts.length > 0 ? `?${parts.join("&")}` : "";
  }

  /**
   * Fetch single employee commission records by NTID.
   * Endpoint: /GetEmployeeCommission?NTID=...
   */
  async getEmployeeCommission(params: GetEmployeeCommissionParams): Promise<CommissionRow[]> {
    const queryParams: Record<string, string | number | undefined | null> = {
      NTID: params.ntid,
    };
    if (params.otp) {
      queryParams.OTP = params.otp;
    }

    const query = this.buildQueryString(queryParams);
    const url = `${this.baseUrl}${COMMISSION_API_PATHS.getEmployeeCommission}${query}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch employee commission (${response.status}: ${response.statusText})`,
      );
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }

  /**
   * Fetch all employees commission market-wise, optionally filtered by state, market, or district.
   * Endpoint: /GetAllEmployeeCommissionMarketWise?OTP=...&state=...&market=...&district=...
   */
  async getAllEmployeeCommissionMarketWise(
    params: GetAllCommissionParams = {},
  ): Promise<CommissionRow[]> {
    const query = this.buildQueryString({
      OTP: params.otp ?? DEFAULT_OTP,
      state: params.state,
      market: params.market,
      district: params.district,
    });

    const url = `${this.baseUrl}${COMMISSION_API_PATHS.getAllEmployeeCommissionMarketWise}${query}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch market commission data (${response.status}: ${response.statusText})`,
      );
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }

  /**
   * Automatically determines the appropriate commission API call based on the user's role and assigned hierarchy.
   */
  async getCommissionByUserContext(user: CommissionUserContext | null): Promise<{
    role: string;
    rows: CommissionRow[];
  }> {
    if (!user) {
      return { role: "user", rows: [] };
    }

    const commissionPortal = user.portalAccess?.find((p) => p.portalName === "commission");
    const role = commissionPortal?.roleName || "user";

    let rows: CommissionRow[] = [];

    if (role === "user") {
      // Default / employee NTID
      const ntid = user.ntid || "SPC44739";
      rows = await this.getEmployeeCommission({ ntid });
    } else if (role === "admin") {
      rows = await this.getAllEmployeeCommissionMarketWise();
    } else if (role === "stateManager") {
      const stateName = user.states?.[0]?.name;
      rows = await this.getAllEmployeeCommissionMarketWise({ state: stateName });
    } else if (role === "marketManager") {
      const marketName = user.markets?.[0]?.name;
      rows = await this.getAllEmployeeCommissionMarketWise({ market: marketName });
    } else if (role === "districtManager") {
      const districtName = user.districts?.[0]?.name;
      rows = await this.getAllEmployeeCommissionMarketWise({ district: districtName });
    } else {
      rows = await this.getAllEmployeeCommissionMarketWise();
    }

    return { role, rows };
  }

  /**
   * Fetch executive dashboard summary metrics and charts (summary cards, commission trend, top markets, monthly boxes).
   * Endpoint: https://leasingapi2.techno-communications.com/GetDashboard?month=...&year=...&trendMonths=...
   */
  async getDashboard(params: GetCommissionDashboardParams = {}): Promise<CommissionDashboardData> {
    const now = new Date();
    const defaultMonth = now.getMonth() + 1;
    const defaultYear = now.getFullYear();

    const query = this.buildQueryString({
      month: params.month ?? defaultMonth,
      year: params.year ?? defaultYear,
      trendMonths: params.trendMonths ?? params.month ?? defaultMonth,
    });

    const url = `${LEASING_COMMISSION_API_BASE_URL}${COMMISSION_API_PATHS.getDashboard}${query}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch commission dashboard data (${response.status}: ${response.statusText})`,
      );
    }

    const json: CommissionDashboardResponse = await response.json();
    return json.data;
  }

  /**
   * Fetch dashboard summary metrics (MTD stats, trends, top markets).
   */
  async getDashboardMetrics(params: { otp?: string } = {}): Promise<CommissionRow[]> {
    return this.getAllEmployeeCommissionMarketWise({ otp: params.otp ?? DEFAULT_OTP });
  }

  /**
   * Retrieves the authentication token from storage if available.
   */
  private getAuthToken(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem("token");
    } catch {
      return null;
    }
  }

  /**
   * Fetch list of markets from the markets endpoint.
   * Endpoint: https://leasingapi.techno-communications.com/api/markets/get-all
   */
  async getMarkets(): Promise<CommissionMarket[]> {
    try {
      const headers: Record<string, string> = {
        accept: "application/json, text/plain, */*",
      };

      const token = this.getAuthToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        headers["token"] = token;
      }

      const url = `${API_BASE_URL}${MARKET_API_PATHS.getAll}`;
      const response = await fetch(url, {
        method: "GET",
        headers,
      });

      if (!response.ok) {
        console.error(`Failed to fetch markets (${response.status}: ${response.statusText})`);
        return [];
      }

      const json = await response.json();

      // Handle standard envelope { success: true, message: "...", data: [...] }
      if (json && typeof json === "object" && Array.isArray(json.data)) {
        return json.data as CommissionMarket[];
      }

      // Fallback for direct array response
      if (Array.isArray(json)) {
        return json as CommissionMarket[];
      }

      return [];
    } catch (error) {
      console.error("Error in CommissionService.getMarkets:", error);
      return [];
    }
  }

  /**
   * Fetch paginated employee commission records market-wise with date filtering.
   * Endpoint: https://leasingapi2.techno-communications.com/GetAllEmployeeCommissionMarketWiseWithPagination
   */
  async getAllEmployeeCommissionMarketWiseWithPagination(
    params: CommissionPaginationParams,
  ): Promise<CommissionPaginationResponse> {
    const query = this.buildQueryString({
      fromDate: params.fromDate,
      toDate: params.toDate,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 100,
      market: params.market && params.market !== "all" ? params.market : undefined,
    });

    const url = `${LEASING_COMMISSION_API_BASE_URL}${COMMISSION_API_PATHS.getAllEmployeeCommissionMarketWiseWithPagination}${query}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch commission pagination data (${response.status}: ${response.statusText})`,
      );
    }

    const json = await response.json();
    return {
      page: Number(json.page) || 1,
      pageSize: Number(json.pageSize) || 100,
      totalRecords: Number(json.totalRecords) || 0,
      totalPages: Number(json.totalPages) || 0,
      hasPreviousPage: Boolean(json.hasPreviousPage),
      hasNextPage: Boolean(json.hasNextPage),
      data: Array.isArray(json.data) ? json.data : [],
    };
  }

  /**
   * Fetch paginated commission records from dailyCommission.final_commission_summary.
   * Endpoint: /api/DailyCommission/GetDailyCommission?fromDate=...&toDate=...&page=...&size=...&state=...&market=...&district=... (page is 0-based)
   */
  async getDailyCommission(params: CommissionPaginationParams): Promise<CommissionPaginationResponse> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 100;
    const query = this.buildQueryString({
      fromDate: params.fromDate,
      toDate: params.toDate,
      page: page - 1,
      size: pageSize,
      state: params.state?.trim() || undefined,
      market: params.market && params.market !== "all" ? params.market.trim() : undefined,
      district: params.district?.trim() || undefined,
      search: params.search?.trim() || undefined,
    });

    const url = `${API_BASE_URL}${COMMISSION_API_PATHS.getDailyCommission}${query}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to fetch commission data (${response.status}: ${response.statusText})`);
    }

    const json = await response.json();
    const totalRecords = Number(json.pagination?.totalRecords) || 0;
    const totalPages = Number(json.pagination?.totalPages) || 0;
    return {
      page,
      pageSize,
      totalRecords,
      totalPages,
      hasPreviousPage: page > 1,
      hasNextPage: page < totalPages,
      data: Array.isArray(json.data) ? json.data : [],
    };
  }
}

/**
 * Singleton instance of CommissionService
 */
export const commissionService = new CommissionService();
