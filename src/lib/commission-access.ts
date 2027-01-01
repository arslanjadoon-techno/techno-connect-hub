/**
 * Sales Points (Commission) portal role helpers.
 * Centralizes role normalization and page-level access rules so sidebar
 * navigation and route guards always stay in sync.
 */

export const SALES_POINTS_USER_ALLOWED_PATHS = [
  "/sales-points/my-sales-points",
  "/sales-points/privacy",
  "/sales-points/support",
] as const;

const SALES_POINTS_USER_ALLOWED_SET = new Set<string>(SALES_POINTS_USER_ALLOWED_PATHS);

function normalizeToken(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");
}

function isCommissionPortalEntry(portalName: unknown): boolean {
  const normalized = normalizeToken(portalName);
  return normalized === "commission" || normalized.includes("commiss");
}

/**
 * Returns the normalized role assigned specifically to the Sales Points
 * (commission) portal, or an empty string when no portal-specific role exists.
 */
export function getCommissionPortalRole(user: any): string {
  const portalAccess = Array.isArray(user?.portalAccess) ? user.portalAccess : [];
  const entry = portalAccess.find((p: any) => isCommissionPortalEntry(p?.portalName));
  return normalizeToken(entry?.roleName);
}

/**
 * Returns true when the user holds the admin role in the Sales Points portal.
 */
export function isCommissionAdmin(user: any): boolean {
  return getCommissionPortalRole(user).includes("admin");
}

/**
 * Returns true when the user should be restricted to the standard 'user' view
 * inside the Sales Points portal (My Sales Points, Privacy, and Support only).
 */
export function isCommissionUserRole(user: any): boolean {
  const portalRole = getCommissionPortalRole(user);
  if (portalRole) {
    return portalRole === "user" || portalRole === "employee";
  }

  // Fallback to the global role when no portal-specific roleName is present.
  const fallbackRole = normalizeToken(user?.role?.name || user?.roleName || user?.role);
  return !fallbackRole || fallbackRole === "user" || fallbackRole === "employee";
}

/**
 * Checks whether a sidebar navigation URL is allowed for the given user
 * inside the Sales Points portal.
 */
export function isSalesPointsNavItemAllowed(url: string, user: any): boolean {
  if (isCommissionAdmin(user)) {
    return url !== "/sales-points/my-sales-points" && url !== "/sales-points/houses";
  }
  if (isCommissionUserRole(user)) {
    return SALES_POINTS_USER_ALLOWED_SET.has(url);
  }
  return (
    url !== "/sales-points/dashboard" &&
    url !== "/sales-points/daily-sales-points" &&
    url !== "/sales-points/structure"
  );
}
