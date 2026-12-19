import {
  API_BASE_URL,
  USER_API_PATHS,
  HIRARCHY_API_PATHS,
  AUTH_PATHS,
  STATE_API_PATHS,
  DISTRICT_API_PATHS,
  MARKET_API_PATHS,
  STORE_API_PATHS,
  HOUSE_API_PATHS,
  EXTERNAL_TEAM_API_PATHS,
  DEPARTMENT_API_PATHS,
  PORTAL_API_PATHS,
} from "@/lib/config";
import {
  AUTH_TOKEN_KEY,
  AuthSessionRequiredError,
  fetchWithAuthSession,
  getAuthSession,
  setManagedAuthToken,
} from "@/lib/auth-session";

/**
 * LocalStorage keys.
 *  - `token` — raw JWT returned by the login API.
 *  - `user`  — full user object exactly as returned by the login API.
 *  - `permissions` — the user's permission catalog entries, also from the login response.
 * These keys are intentionally short / generic so other tooling can read them.
 */
export const TOKEN_KEY = AUTH_TOKEN_KEY;
export const USER_KEY = "user";
export const PERMISSIONS_KEY = "permissions";

/** Mirrors TechnoComm.DTO.UserPermissionResponse (camelCased). */
export interface UserPermissionEntry {
  permissionId: number;
  permissionKey: string;
  permissionName: string;
  permissionDescription?: string | null;
  portalId: number;
  portalName?: string | null;
  accessLevel: "hide" | "read" | "write";
}

export function getStoredPermissions(): UserPermissionEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PERMISSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setStoredPermissions(permissions: UserPermissionEntry[] | null | undefined) {
  if (typeof window === "undefined") return;
  try {
    if (permissions && permissions.length > 0)
      window.localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(permissions));
    else window.localStorage.removeItem(PERMISSIONS_KEY);
  } catch {
    /* ignore */
  }
}

export function getToken(): string | null {
  return getAuthSession()?.token ?? null;
}

export function setToken(token: string | null) {
  setManagedAuthToken(token);
}

export function getStoredUser<T = BackendUser>(): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: unknown | null) {
  if (typeof window === "undefined") return;
  try {
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

export interface ApiEnvelope<T> {
  pagination: any;
  success: boolean;
  message: string;
  data: T;
}

interface RequestOpts {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(path: string, opts: RequestOpts = {}): Promise<ApiEnvelope<T>> {
  const isFormData = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const session = opts.auth === false ? null : getAuthSession();
  if (opts.auth !== false && !session) throw new AuthSessionRequiredError();
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    accept: "*/*",
    Accept: "*/*",
  };
  if (session) {
    headers["Authorization"] = `Bearer ${session.token}`;
    headers["token"] = session.token;
  }
  const request = {
    method: opts.method ?? "GET",
    headers,
    body:
      opts.body == null
        ? undefined
        : isFormData
          ? (opts.body as FormData)
          : JSON.stringify(opts.body),
  } satisfies RequestInit;
  const res = session
    ? await fetchWithAuthSession(`${API_BASE_URL}${path}`, request, session)
    : await fetch(`${API_BASE_URL}${path}`, request);
  let json: ApiEnvelope<T>;
  try {
    json = await res.json();
  } catch {
    throw new Error(`Network error (${res.status})`);
  }
  if (!res.ok || !json.success) {
    throw new Error(json?.message || `Request failed (${res.status})`);
  }
  return json;
}

// ---------- Domain types matching backend ---------- //

export interface BackendUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: { id: number; name: string };
  department: { id: number; name: string } | null;
  state: { id: string; name: string } | null;
  district: { id: string; name: string } | null;
  market: { id: string; name: string } | null;
  store: { id: string; name: string } | null;
  profileImage?: string | null;
  active?: boolean;
  managerId?: number | null;
  manager?: ManagerCandidate | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagerCandidate {
  id: number;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  // Only populated by getMarketManagers ("Market Manager" / "District
  // Manager", from market_user_titles) - undefined for other callers.
  title?: string | null;
}

// ---------- Auth ---------- //

export interface TwoFaSetupData {
  secretKey: string;
  qrCodeUrl: string;
}

export const authApi = {
  totpLogin: (email: string, password: string) =>
    apiRequest<any>(AUTH_PATHS.totpLogin, {
      method: "POST",
      body: { email, password },
      auth: false,
    }),
  totpVerify: (partialToken: string, code: string) =>
    apiRequest<{ token: string; user: BackendUser; permissions?: any[] }>(AUTH_PATHS.totpVerify, {
      method: "POST",
      body: { partialToken, code },
      auth: false,
    }),
  login: (email: string, password: string) =>
    apiRequest<any>(AUTH_PATHS.login, {
      method: "POST",
      body: { email, password },
      auth: false,
    }),
  forgotPassword: (email: string) =>
    apiRequest<any>(AUTH_PATHS.forgotPassword, { method: "POST", body: { email }, auth: false }),
  resetPasswordVerify: (partialToken: string, code: string) =>
    apiRequest<any>(AUTH_PATHS.resetPasswordVerify, {
      method: "POST",
      body: { partialToken, code },
      auth: false,
    }),
  resetPassword: (partialToken: string, newPassword: string) =>
    apiRequest<null>(AUTH_PATHS.resetPassword, {
      method: "POST",
      body: { partialToken, newPassword },
      auth: false,
    }),
  verifyOtp: (email: string, otp: string) =>
    apiRequest<null>(AUTH_PATHS.verifyOtp, { method: "POST", body: { email, otp }, auth: false }),
  twoFaSetup: (email: string) =>
    apiRequest<TwoFaSetupData>(AUTH_PATHS.twoFaSetup, {
      method: "POST",
      body: { email },
      auth: false,
    }),
  twoFaVerifyEnable: (email: string, code: string) =>
    apiRequest<null>(AUTH_PATHS.twoFaVerifyEnable, {
      method: "POST",
      body: { email, code },
      auth: false,
    }),
  twoFaLoginVerify: (email: string, code: string) =>
    apiRequest<{ token: string; user: BackendUser }>(AUTH_PATHS.twoFaLoginVerify, {
      method: "POST",
      body: { email, code },
      auth: false,
    }),
};

// ---------- States / Department / Markets / Districts ---------- //

export const hierarchyApi = {
  getRoles: () => apiRequest<string[]>("/api/users/roles"),
  getDepartments: () => apiRequest<{ id: number; name: string }[]>("/api/departments/get-all"),
  getStates: () =>
    apiRequest<{ id: number; name: string }[]>("/api/states/search", { method: "POST" }),
  getMarkets: () =>
    apiRequest<{ id: number; name: string; stateId: number }[]>("/api/markets/get-all"),
  getDistricts: () =>
    apiRequest<{ id: number; name: string; marketId: number }[]>("/api/districts/get-all"),
  getDistrictsByState: (id: string | number) =>
    apiRequest<BackendUser>(HIRARCHY_API_PATHS.getDistrictsByState(id)),
};

// ---------- Users ---------- //

export interface AddUserPayload {
  fullName: string;
  email: string;
  password: string;
  role: string;
  departmentId: number | null;
  departmentName: string | null;
  stateId?: number | null;
  districtId?: number | null;
  marketId?: number | null;
  storeId?: number | null;
  phone?: string | null;
  managerId?: number | null;
  removeManager?: boolean;
}

export const usersApi = {
  getAll: (params?: { page?: number; size?: number; department?: string; portal?: string }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);

      if (params.department !== undefined && params.department !== "all") {
        queryParts.push(`department=${encodeURIComponent(params.department)}`);
      }

      // 🌟 FIXED: URL parameters build karte waqt bhi role query string ko portal mapping me update kar diya
      if (params.portal !== undefined && params.portal !== "all") {
        queryParts.push(`portal=${encodeURIComponent(params.portal)}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<BackendUser[]>(`${USER_API_PATHS.getAll}${queryString}`);
  },

  search: (params: string | { search: string; department?: string }) => {
    const searchVal = typeof params === "string" ? params : params.search;
    const deptVal = typeof params === "object" ? params.department : undefined;
    const queryParts: string[] = [`search=${encodeURIComponent(searchVal)}`];
    if (deptVal && deptVal !== "all") {
      queryParts.push(`department=${encodeURIComponent(deptVal)}`);
    }
    return apiRequest<BackendUser[]>(`${USER_API_PATHS.search}?${queryParts.join("&")}`);
  },

  getManagerCandidates: (excludeUserId?: string | number) => {
    const query = excludeUserId == null
      ? ""
      : `?excludeUserId=${encodeURIComponent(excludeUserId)}`;
    return apiRequest<ManagerCandidate[]>(`${USER_API_PATHS.managerCandidates}${query}`);
  },

  // Users with the "Market Manager" role scoped to this market - used by
  // Housing Leasing's Occupants page to pick a house's Point of Contact.
  getMarketManagers: (marketId: string | number) =>
    apiRequest<ManagerCandidate[]>(
      `${USER_API_PATHS.marketManagers}?marketId=${encodeURIComponent(marketId)}`,
    ),

  get: (id: string | number) => apiRequest<BackendUser>(USER_API_PATHS.user(id)),
  add: (payload: AddUserPayload) =>
    apiRequest<BackendUser>(USER_API_PATHS.addUser, { method: "POST", body: payload }),

  update: (payload: Partial<AddUserPayload> & { id: number }) =>
    apiRequest<BackendUser>(USER_API_PATHS.updateUser, { method: "PUT", body: payload }),

  uploadProfileImage: (id: string | number, file: File) => {
    const body = new FormData();
    body.append("file", file, file.name);
    return apiRequest<BackendUser>(`/api/users/${id}/profile-image`, {
      method: "POST",
      body,
    });
  },

  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : Number(id);
    return apiRequest<null>(USER_API_PATHS.deleteUser, {
      method: "DELETE",
      body: { id: numericId },
    });
  },

  updatePassword: (payload: { email: string; oldPassword: string; newPassword: string }) =>
    apiRequest<null>(USER_API_PATHS.updatePassword, { method: "PUT", body: payload }),

  toggle2FaBypass: (payload: { email: string; bypassStatus: boolean }) =>
    apiRequest<null>(USER_API_PATHS.toggle2FaBypass, { method: "PUT", body: payload }),

  toggleActivationStatus: (payload: { email: string; activationStatus: boolean }) =>
    apiRequest<null>(USER_API_PATHS.toggleActivationStatus, { method: "PUT", body: payload }),
};

// ---------- States ---------- //

export interface StateAssignedUser {
  id: number;
  name: string;
  email?: string;
  phone?: string;
}

export interface State {
  id: number;
  name: string;
  symbol: string;
  assignedUsers?: StateAssignedUser[];
  managerName?: string;
  managerEmail?: string;
  managerPhone?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Pagination params
export interface StateQueryParams {
  page?: number;
  size?: number;
  search?: string;
}

export interface StatePayload {
  name: string;
  symbol: string;
  email?: string | null;
  phone?: string | null;
  managerId?: number | null;
}

export const StatesApi = {
  getAll: (params?: StateQueryParams) => {
    let url: string = STATE_API_PATHS.getAll;

    if (params) {
      const trimmedSearch = params.search?.trim();
      if (trimmedSearch) {
        url = `${STATE_API_PATHS.getAll}?search=${encodeURIComponent(trimmedSearch)}`;
      } else if (params.page !== undefined && params.size !== undefined) {
        url = `${STATE_API_PATHS.getAll}?page=${params.page}&size=${params.size}`;
      }
    }
    return apiRequest<State[]>(url);
  },

  get: (id: string | number) => apiRequest<State>(STATE_API_PATHS.state(id)),

  add: (payload: StatePayload) =>
    apiRequest<State>(STATE_API_PATHS.addState, { method: "POST", body: payload }),

  update: (payload: StatePayload & { id: number }) =>
    apiRequest<State>(STATE_API_PATHS.updateState, { method: "PUT", body: payload }),

  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : id;
    return apiRequest<null>(STATE_API_PATHS.deleteState(numericId), { method: "DELETE" });
  },
};

// ---------- Districts ---------- //

export interface DistrictAssignedUser {
  id: number;
  name: string;
  email?: string;
  phone?: string;
}

export interface District {
  id: number;
  name: string;
  stateId?: number;
  state?: {
    id: number;
    name: string;
    symbol?: string;
    assignedUsers?: DistrictAssignedUser[];
    createdAt?: string;
    updatedAt?: string;
  } | null;
  marketId?: number;
  market?: {
    id: number;
    name: string;
    state?: any;
    assignedUsers?: DistrictAssignedUser[];
    stores?: any[];
    storeCount?: number;
    createdAt?: string;
    updatedAt?: string;
  } | null;
  assignedUsers?: DistrictAssignedUser[];
  stores?: Array<{
    id: number;
    name: string;
    number?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    doorCode?: string | null;
    state?: any;
    district?: any;
    market?: any;
    assignedUsers?: DistrictAssignedUser[];
    createdAt?: string;
    updatedAt?: string;
  }>;
  storeCount?: number;
  manager?: string;
  managerId?: number;
  email?: string | null;
  phone?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const DistrictsApi = {
  // 1. Get All Districts
  getAll: (params?: {
    page?: number;
    size?: number;
    state?: string | number;
    market?: string | number;
  }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);
      if (params.state !== undefined && params.state !== "all") {
        queryParts.push(`state=${encodeURIComponent(String(params.state))}`);
      }
      if (params.market !== undefined && params.market !== "all") {
        queryParts.push(`market=${encodeURIComponent(String(params.market))}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<District[]>(`${DISTRICT_API_PATHS.getAll}${queryString}`);
  },

  // 2. Get Single District
  get: (id: string | number) => apiRequest<District>(DISTRICT_API_PATHS.district(id)),

  // 3. Add District
  add: (payload: {
    name: string;
    stateId?: number;
    marketId?: number;
    managerId?: number | null;
    manager?: string;
    email?: string | null;
    phone?: string | null;
  }) => apiRequest<District>(DISTRICT_API_PATHS.addDistrict, { method: "POST", body: payload }),

  // 4. Update District
  update: (payload: {
    id: number;
    name: string;
    stateId?: number;
    marketId?: number;
    managerId?: number | null;
    manager?: string;
    email?: string | null;
    phone?: string | null;
  }) => apiRequest<District>(DISTRICT_API_PATHS.updateDistrict, { method: "PUT", body: payload }),

  // 5. Delete District
  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : id;
    return apiRequest<null>(DISTRICT_API_PATHS.deleteDistrict(numericId), { method: "DELETE" });
  },
};

// ---------- Markets ---------- //

export interface MarketAssignedUser {
  id: number;
  name: string;
  email?: string;
  phone?: string;
}

export interface Market {
  id: number;
  name: string;
  state?: {
    id: number;
    name: string;
  } | null;
  district?: {
    id: number;
    name: string;
  } | null;
  assignedUsers?: MarketAssignedUser[];
  stores?: any[];
  storeCount?: number;
  manager?: string;
  managerId?: number;
  email?: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const MarketsApi = {
  // Get All Markets (With Full Pagination, State, & District Filtering Support)
  getAll: (params?: {
    page?: number;
    size?: number;
    state?: string | number;
    district?: string | number;
  }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);

      if (params.state !== undefined && params.state !== "all") {
        queryParts.push(`state=${encodeURIComponent(String(params.state))}`);
      }

      if (params.district !== undefined && params.district !== "all") {
        queryParts.push(`district=${encodeURIComponent(String(params.district))}`);
      }

      const searchVal = (params as any).Search || (params as any).search;
      if (searchVal) {
        queryParts.push(`Search=${encodeURIComponent(String(searchVal))}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<Market[]>(`${MARKET_API_PATHS.getAll}${queryString}`);
  },

  get: (id: string | number) => apiRequest<Market>(MARKET_API_PATHS.market(id)),

  add: (payload: {
    name: string;
    stateId: number;
    districtId?: number;
    managerId?: number | null;
    email?: string | null;
    phone?: string | null;
  }) => apiRequest<Market>(MARKET_API_PATHS.addMarket, { method: "POST", body: payload }),

  update: (payload: {
    id: number;
    name: string;
    stateId?: number;
    districtId?: number;
    managerId?: number | null;
    email?: string | null;
    phone?: string | null;
  }) => apiRequest<Market>(MARKET_API_PATHS.updateMarket, { method: "PUT", body: payload }),

  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : Number(id);
    return apiRequest<null>(MARKET_API_PATHS.deleteMarket, {
      method: "DELETE",
      body: { id: numericId },
    });
  },
};

// ---------- Stores ---------- //

export interface Store {
  id: number;
  name: string;
  number: string | null;
  address: string;
  email: string;
  phone: string;
  doorCode: string;
  state: {
    id: number;
    name: string;
  };
  district: {
    id: number;
    name: string;
  };
  market: {
    id: number;
    name: string;
  };
  createdAt?: string;
  updatedAt?: string;
  techId?: string | null;
  isOperating?: boolean | null;
}

export const StoresApi = {
  // Get All Stores (With Full Pagination, State, & District & Market Filtering Support)
  getAll: (params?: {
    page?: number;
    size?: number;
    state?: string | number;
    district?: string | number;
    market?: string | number;
    search?: string;
  }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);

      if (params.state !== undefined && params.state !== "all") {
        queryParts.push(`state=${encodeURIComponent(String(params.state))}`);
      }

      if (params.market !== undefined && params.market !== "all") {
        queryParts.push(`market=${encodeURIComponent(String(params.market))}`);
      }

      if (params.district !== undefined && params.district !== "all") {
        queryParts.push(`district=${encodeURIComponent(String(params.district))}`);
      }

      if (params.search !== undefined && params.search.trim() !== "") {
        queryParts.push(`search=${encodeURIComponent(params.search.trim())}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<Store[]>(`${STORE_API_PATHS.getAll}${queryString}`);
  },

  get: (id: string | number) => apiRequest<Store>(STORE_API_PATHS.store(id)),

  add: (payload: {
    name: string;
    address: string;
    email: string;
    phone: string;
    doorCode: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => apiRequest<Store>(STORE_API_PATHS.addStore, { method: "POST", body: payload }),

  update: (payload: {
    id: number;
    name: string;
    address: string;
    email: string;
    phone: string;
    doorCode: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => apiRequest<Store>(STORE_API_PATHS.updateStore, { method: "PUT", body: payload }),

  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : id;
    return apiRequest<null>(STORE_API_PATHS.deleteStore(numericId), { method: "DELETE" });
  },
};

// ---------- Houses ---------- //

export interface House {
  id: number;
  name: string;
  number: string;
  address: string;
  phone: string;
  stateId: number;
  stateName: string;
  districtId: number;
  districtName: string;
  marketId: number;
  marketName: string;
  // The actual API response (HouseResponse) nests these as
  // state/district/market: { id, name } instead of the flat fields above
  // (which this type has long declared but the backend has never actually
  // sent) - added so callers can read the real shape without having to
  // change what every other existing caller of this type already expects.
  state?: { id: number; name: string };
  district?: { id: number; name: string };
  market?: { id: number; name: string };
  createdAt?: string;
  updatedAt?: string;
}

export const HousesApi = {
  // Get All Houses (With Full Pagination, State, & District & Market Filtering Support)
  getAll: (params?: {
    page?: number;
    size?: number;
    state?: string | number;
    district?: string | number;
    market?: string | number;
  }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);

      if (params.state !== undefined && params.state !== "all") {
        queryParts.push(`state=${params.state}`);
      }

      if (params.district !== undefined && params.district !== "all") {
        queryParts.push(`district=${params.district}`);
      }

      if (params.market !== undefined && params.market !== "all") {
        queryParts.push(`market=${params.market}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<House[]>(`${HOUSE_API_PATHS.getAll}${queryString}`);
  },

  get: (id: string | number) => apiRequest<House>(HOUSE_API_PATHS.house(id)),

  add: (payload: {
    address: string;
    phone: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => apiRequest<House>(HOUSE_API_PATHS.addHouse, { method: "POST", body: payload }),

  update: (payload: {
    id: number;
    address: string;
    phone: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => apiRequest<House>(HOUSE_API_PATHS.updateHouse, { method: "PUT", body: payload }),

  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : id;
    return apiRequest<null>(HOUSE_API_PATHS.deleteHouse(numericId), { method: "DELETE" });
  },
};

// ---------- External Teams ---------- //

export interface ExternalVendor {
  id: number;
  name: string;
  phone: string;
  marketId: number;
  address: string;
  workNature: string;
  createdAt?: string;
  updatedAt?: string;
}

export const ExternalTeamApi = {
  // 1. Get All Vendors (Only Pagination + Market ID filter)
  getAll: (params?: { page?: number; size?: number; market?: string | number }) => {
    const queryParts: string[] = [];

    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);
      if (params.market !== undefined && params.market !== "all") {
        queryParts.push(`market=${params.market}`);
      }
    }

    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<ExternalVendor[]>(`${EXTERNAL_TEAM_API_PATHS.getAll}${queryString}`);
  },

  // 2. Get Single Vendor
  get: (id: string | number) => apiRequest<ExternalVendor>(EXTERNAL_TEAM_API_PATHS.state(id)),

  // 3. Add Vendor
  add: (payload: {
    name: string;
    phone: string;
    marketId: number;
    address: string;
    workNature: string;
  }) =>
    apiRequest<ExternalVendor>(EXTERNAL_TEAM_API_PATHS.addState, { method: "POST", body: payload }),

  // 4. Update Vendor
  update: (payload: {
    id: number;
    name: string;
    phone: string;
    address: string;
    workNature: string;
  }) =>
    apiRequest<ExternalVendor>(EXTERNAL_TEAM_API_PATHS.updateState, {
      method: "PUT",
      body: payload,
    }),

  // 5. Delete Vendor
  delete: (payload: { id: number }) =>
    apiRequest<null>(EXTERNAL_TEAM_API_PATHS.deleteState, { method: "DELETE", body: payload }),
};

// ---------- Departments ---------- //

export interface DepartmentEntity {
  id: number;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export type Department = DepartmentEntity;

export const DepartmentsApi = {
  getAll: (params?: PaginationParams & { Search?: string; search?: string }) => {
    const queryParts: string[] = [];
    if (params) {
      if (params.page !== undefined) queryParts.push(`page=${params.page}`);
      if (params.size !== undefined) queryParts.push(`size=${params.size}`);
      const searchVal = params.Search || params.search;
      if (searchVal) queryParts.push(`Search=${encodeURIComponent(String(searchVal))}`);
    }
    const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return apiRequest<DepartmentEntity[]>(`${DEPARTMENT_API_PATHS.getAll}${queryString}`);
  },
  get: (id: string | number) => apiRequest<DepartmentEntity>(DEPARTMENT_API_PATHS.department(id)),
  add: (payload: { name: string }) =>
    apiRequest<DepartmentEntity>(DEPARTMENT_API_PATHS.addDepartment, {
      method: "POST",
      body: payload,
    }),
  update: (payload: { id: number; name: string }) =>
    apiRequest<DepartmentEntity>(DEPARTMENT_API_PATHS.updateDepartment, {
      method: "PUT",
      body: payload,
    }),
  delete: (id: number | string | { id: number | string }) => {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : id;
    return apiRequest<null>(DEPARTMENT_API_PATHS.deleteDepartment, {
      method: "DELETE",
      body: { id: Number(numericId) },
    });
  },
};

// ---------- Portals ---------- //

export interface Portal {
  id: number;
  name: string;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

export const PortalApi = {
  getAll: (params?: PaginationParams) => {
    let url: string = PORTAL_API_PATHS.getAll;
    if (params && params.page !== undefined && params.size !== undefined) {
      url = `${PORTAL_API_PATHS.getAll}?page=${params.page}&size=${params.size}`;
    }
    return apiRequest<Portal[]>(url);
  },
};
