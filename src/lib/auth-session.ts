export const AUTH_TOKEN_KEY = "token";
const USER_KEY = "user";
const PERMISSIONS_KEY = "permissions";

export type AuthSessionSnapshot = {
  token: string;
  version: number;
};

export class AuthSessionRequiredError extends Error {
  constructor() {
    super("A valid authenticated session is required for this request.");
    this.name = "AuthSessionRequiredError";
  }
}

export type AuthInvalidationReason =
  | "manual-logout"
  | "unauthorized"
  | "missing-token"
  | "invalid-token"
  | "expired-token"
  | "missing-user";

export type AuthInvalidation = {
  reason: AuthInvalidationReason;
  preservePresence: boolean;
};

type InvalidationListener = (invalidation: AuthInvalidation) => void;

let observedToken: string | null | undefined;
let sessionVersion = 0;
let expiryTimer: number | undefined;
let expiryTimerVersion = -1;
let monitorCleanup: (() => void) | undefined;
let pendingInvalidationCleanup = false;
const invalidationListeners = new Set<InvalidationListener>();

const readRawToken = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY)?.trim() || null;
  } catch {
    return null;
  }
};

const hasStoredAuthData = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(
      window.localStorage.getItem(USER_KEY) ||
        window.localStorage.getItem(PERMISSIONS_KEY) ||
        window.localStorage.getItem(AUTH_TOKEN_KEY),
    );
  } catch {
    return false;
  }
};

const hasStoredUser = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(USER_KEY)?.trim());
  } catch {
    return false;
  }
};

const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const bytes = Uint8Array.from(window.atob(padded), (character) => character.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

export function getTokenExpiration(token: string): number | null {
  if (typeof window === "undefined") return null;
  const payload = decodeJwtPayload(token);
  const expiration = payload?.exp;
  if (typeof expiration !== "number" || !Number.isFinite(expiration)) return null;
  const expirationMilliseconds = expiration * 1000;
  return Number.isFinite(expirationMilliseconds) ? expirationMilliseconds : null;
}

export function isValidAuthToken(token: string | null | undefined): token is string {
  if (!token || typeof window === "undefined") return false;
  const expiration = getTokenExpiration(token);
  return expiration !== null && expiration > Date.now();
}

export function peekValidAuthToken(): string | null {
  const token = readRawToken();
  return isValidAuthToken(token) ? token : null;
}

const adoptToken = (token: string): AuthSessionSnapshot => {
  if (observedToken !== token) {
    observedToken = token;
    sessionVersion += 1;
  }
  return { token, version: sessionVersion };
};

const clearExpiryTimer = () => {
  if (expiryTimer !== undefined && typeof window !== "undefined") {
    window.clearTimeout(expiryTimer);
    expiryTimer = undefined;
    expiryTimerVersion = -1;
  }
};

const scheduleExpiry = (snapshot: AuthSessionSnapshot) => {
  if (typeof window === "undefined" || !monitorCleanup) return;
  if (expiryTimer !== undefined && expiryTimerVersion === snapshot.version) return;
  clearExpiryTimer();
  const expiration = getTokenExpiration(snapshot.token);
  if (expiration === null) return;
  const delay = Math.max(0, Math.min(expiration - Date.now(), 2_147_000_000));
  expiryTimerVersion = snapshot.version;
  expiryTimer = window.setTimeout(() => {
    expiryTimer = undefined;
    expiryTimerVersion = -1;
    const current = getAuthSession();
    if (current && current.token === snapshot.token && current.version === snapshot.version) {
      scheduleExpiry(current);
    }
  }, delay);
};

export function subscribeToAuthInvalidation(listener: InvalidationListener): () => void {
  invalidationListeners.add(listener);
  return () => invalidationListeners.delete(listener);
}

export function consumePendingAuthInvalidationCleanup(): boolean {
  const pending = pendingInvalidationCleanup;
  pendingInvalidationCleanup = false;
  return pending;
}

export function invalidateAuthSession(options: {
  reason: AuthInvalidationReason;
  expectedSession?: AuthSessionSnapshot;
  preservePresence?: boolean;
}): boolean {
  if (typeof window === "undefined") return false;

  const currentToken = readRawToken();
  if (options.expectedSession) {
    if (
      currentToken !== options.expectedSession.token ||
      sessionVersion !== options.expectedSession.version
    ) {
      return false;
    }
  }

  if (!currentToken && !observedToken && !hasStoredAuthData()) return false;

  clearExpiryTimer();
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    window.localStorage.removeItem(PERMISSIONS_KEY);
    window.localStorage.removeItem("accessToken");
    window.localStorage.removeItem("userId");
    window.localStorage.removeItem("chat_presence");
    window.localStorage.removeItem("chat_mention_notifications");
    window.localStorage.removeItem("chat_notifications_enabled");
    window.localStorage.removeItem("chat:desktop-notification-claims");
  } catch {
    // The in-memory session still gets invalidated if storage is unavailable.
  }

  observedToken = null;
  sessionVersion += 1;
  pendingInvalidationCleanup = true;
  const invalidation: AuthInvalidation = {
    reason: options.reason,
    preservePresence: options.preservePresence === true,
  };

  for (const listener of invalidationListeners) {
    try {
      listener(invalidation);
    } catch (error) {
      console.error("Auth invalidation listener failed", error);
    }
  }
  window.dispatchEvent(new CustomEvent("auth:logout", { detail: invalidation }));
  return true;
}

export function getAuthSession(): AuthSessionSnapshot | null {
  const token = readRawToken();
  if (!isValidAuthToken(token)) {
    const reason: AuthInvalidationReason = token
      ? getTokenExpiration(token) === null
        ? "invalid-token"
        : "expired-token"
      : "missing-token";
    if (token || observedToken || hasStoredAuthData()) invalidateAuthSession({ reason });
    return null;
  }

  const snapshot = adoptToken(token);
  if (!hasStoredUser()) {
    invalidateAuthSession({ reason: "missing-user", expectedSession: snapshot });
    return null;
  }
  scheduleExpiry(snapshot);
  return snapshot;
}

export function getValidAuthToken(): string | null {
  return getAuthSession()?.token ?? null;
}

export function invalidateSessionForUnauthorized(snapshot: AuthSessionSnapshot): void {
  invalidateAuthSession({ reason: "unauthorized", expectedSession: snapshot });
}

export async function fetchWithAuthSession(
  input: RequestInfo | URL,
  init: RequestInit,
  snapshot: AuthSessionSnapshot,
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401) invalidateSessionForUnauthorized(snapshot);
  return response;
}

export function installAuthFetchInterceptor(): () => void {
  if (typeof window === "undefined") return () => undefined;

  const originalFetch = window.fetch;
  const interceptedFetch: typeof window.fetch = async (input, init) => {
    const requestHeaders = new Headers(
      init?.headers !== undefined
        ? init.headers
        : input instanceof Request
          ? input.headers
          : undefined,
    );

    const authorization = requestHeaders.get("Authorization") || "";
    const bearerToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    const requestToken = bearerToken || requestHeaders.get("token")?.trim() || null;
    const session = requestToken ? getAuthSession() : null;
    const requestSession = session?.token === requestToken ? session : null;

    const response = await originalFetch.call(window, input, init);
    if (response.status === 401 && requestSession) {
      invalidateSessionForUnauthorized(requestSession);
    }
    return response;
  };

  let originalDescriptor: PropertyDescriptor | undefined;
  let installedViaDefine = false;

  try {
    originalDescriptor = Object.getOwnPropertyDescriptor(window, "fetch");
    const canAssignDirectly = Boolean(originalDescriptor?.writable || originalDescriptor?.set);
    const canRedefine = !originalDescriptor || originalDescriptor.configurable;

    if (canAssignDirectly) {
      window.fetch = interceptedFetch;
    } else if (canRedefine) {
      // Some runtimes expose fetch as a getter-only property; redefine it on window when allowed.
      Object.defineProperty(window, "fetch", {
        value: interceptedFetch,
        writable: true,
        configurable: true,
        enumerable: originalDescriptor?.enumerable ?? true,
      });
      installedViaDefine = true;
    } else {
      console.warn("Auth fetch interceptor skipped because window.fetch is read-only.");
      return () => undefined;
    }
  } catch (error) {
    console.warn("Auth fetch interceptor could not be installed.", error);
    return () => undefined;
  }

  return () => {
    if (window.fetch !== interceptedFetch) return;
    try {
      if (installedViaDefine) {
        if (originalDescriptor) {
          Object.defineProperty(window, "fetch", originalDescriptor);
        } else {
          delete (window as { fetch?: typeof window.fetch }).fetch;
        }
      } else {
        window.fetch = originalFetch;
      }
    } catch {
      // Ignore restore errors in restricted runtime environments.
    }
  };
}

export function installAuthXhrInterceptor(): () => void {
  if (typeof window === "undefined" || typeof XMLHttpRequest === "undefined") {
    return () => undefined;
  }

  const prototype = XMLHttpRequest.prototype;
  const originalOpen = prototype.open;
  const originalSetRequestHeader = prototype.setRequestHeader;
  const originalSend = prototype.send;
  const requestHeaders = new WeakMap<XMLHttpRequest, Map<string, string>>();

  prototype.open = function (
    method: string,
    url: string | URL,
    async: boolean = true,
    username?: string | null,
    password?: string | null,
  ) {
    requestHeaders.set(this, new Map());
    return originalOpen.call(this, method, url, async, username, password);
  };

  prototype.setRequestHeader = function (name: string, value: string) {
    const result = originalSetRequestHeader.call(this, name, value);
    const headers = requestHeaders.get(this) ?? new Map<string, string>();
    headers.set(name.toLowerCase(), value);
    requestHeaders.set(this, headers);
    return result;
  };

  prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
    const headers = requestHeaders.get(this);
    const authorization = headers?.get("authorization") || "";
    const bearerToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    const requestToken = bearerToken || headers?.get("token")?.trim() || null;
    requestHeaders.delete(this);
    const session = requestToken ? getAuthSession() : null;
    const requestSession = session?.token === requestToken ? session : null;

    if (requestSession) {
      this.addEventListener(
        "loadend",
        () => {
          if (this.status === 401) invalidateSessionForUnauthorized(requestSession);
        },
        { once: true },
      );
    }
    return originalSend.call(this, body);
  };

  return () => {
    if (prototype.open !== originalOpen) prototype.open = originalOpen;
    if (prototype.setRequestHeader !== originalSetRequestHeader) {
      prototype.setRequestHeader = originalSetRequestHeader;
    }
    if (prototype.send !== originalSend) prototype.send = originalSend;
  };
}

export function setManagedAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  const normalized = token?.trim() || null;

  if (!normalized) {
    invalidateAuthSession({ reason: "manual-logout", preservePresence: false });
    return;
  }

  if (!isValidAuthToken(normalized)) {
    try {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // Continue with invalidation even when storage cannot be changed.
    }
    invalidateAuthSession({ reason: "invalid-token" });
    return;
  }

  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, normalized);
  } catch {
    // The in-memory auth state may still be established for this page load.
  }
  if (observedToken === normalized) sessionVersion += 1;
  const snapshot = adoptToken(normalized);
  scheduleExpiry(snapshot);
}

export function startAuthSessionMonitor(): () => void {
  if (typeof window === "undefined") return () => undefined;
  monitorCleanup?.();

  const checkSession = () => {
    const token = readRawToken();
    if (!token || !isValidAuthToken(token)) {
      if (token || observedToken || hasStoredAuthData()) getAuthSession();
      return;
    }

    getAuthSession();
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || [AUTH_TOKEN_KEY, USER_KEY, PERMISSIONS_KEY].includes(event.key)) {
      checkSession();
    }
  };
  const handleFocus = () => checkSession();
  const handleVisibility = () => {
    if (document.visibilityState === "visible") checkSession();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener("focus", handleFocus);
  document.addEventListener("visibilitychange", handleVisibility);
  monitorCleanup = () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("focus", handleFocus);
    document.removeEventListener("visibilitychange", handleVisibility);
    clearExpiryTimer();
    monitorCleanup = undefined;
  };

  checkSession();
  return monitorCleanup;
}
