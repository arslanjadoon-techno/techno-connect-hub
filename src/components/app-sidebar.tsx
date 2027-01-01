import { Link, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  TicketCheck,
  MessagesSquare,
  MapPin,
  Store as StoreIcon,
  Building2,
  Network,
  Users as UsersIcon,
  Wrench,
  ShieldCheck,
  Home,
  Sparkles,
  Ticket as TicketIcon,
  BarChart3,
  DollarSign,
  Briefcase,
  CalendarDays,
  FileText,
  KeyRound,
  Award,
  Milestone,
  Trophy,
  ChevronUp,
  ChevronDown,
  LockKeyhole,
  Contact,
  CalendarPlus,
  CheckSquare,
  CalendarCheck,
  PlusCircle,
  UserCheck,
  BookOpen,
  SlidersHorizontal,
  Target,
  FileSpreadsheet,
  Upload,
  TrendingUp,
  AlertCircle,
  ClipboardList,
  Receipt,
  FileSignature,
  Eye,
  FolderKanban,
  Video,
  ClipboardCheck,
  Smartphone,
  Zap,
  Landmark,
  Scale,
  Link2,
  Share2,
  Users,
  MessageCircle,
  Phone,
  UsersRound,
  Paperclip,
  StickyNote,
  Shield,
} from "lucide-react";
import { getSchedulingScope } from "@/services/portals/scheduling/types";
import { canAccessAddDevices } from "@/lib/device-access";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/lib/auth";
import { RECON_PAGE_URLS, useReconAccess } from "@/pages/portals/recon/useReconAccess";
import { hasOtpAccess, hasPortalAccess } from "@/lib/otp-access";
import { LEASING_PAGE_PERMISSION_KEYS } from "@/lib/leasing-permissions";
import { HOUSING_LEASING_PAGE_PERMISSION_KEYS } from "@/lib/housing-leasing-permissions";
import { getChatConversationsService } from "@/services/Team-chat/chat.service";
import { getUnreadCount } from "@/pages/team-chat/chatHealper";
import {
  getSurveillanceRole,
  canAccessSurveillanceDashboard,
  canRequestSurveillance,
  canValidateSurveillance,
  canAccessSurveillanceReports,
  SHARED_SURVEILLANCE_BASE,
} from "@/services/portals/surveillance/types";
import { surveillanceService } from "@/services/portals/surveillance/surveillance.service";

type SubItem = { title: string; url: string; icon?: any; badge?: number };
type Item = { title: string; url: string; icon: any; children?: SubItem[]; badge?: number };
type Group = { title: string; icon: any; items: Item[] };

// Temporarily hidden from the sidebar menu until AI Chat is implemented.
// Set to true to restore the menu item without modifying routes or page code.
const SHOW_AI_CHAT_MENU_ITEM = false;
const TEAM_CHAT_GROUP_TITLE = "Team Chat";
const TEAM_CHAT_SUBROUTE_PREFIXES = [
  "/chat/groups",
  "/chat/calls",
  "/chat/media",
  "/chat/notes",
  "/chat/admin",
];

const topItems: Item[] = [
  { title: "AI Chat", url: "/ai-chat", icon: Sparkles },
  { title: "Team Chat", url: "/chat", icon: MessagesSquare },
];

const otpManagerGroup: Group = {
  title: "Manager",
  icon: UserCheck,
  items: [{ title: "OTP Approvals", url: "/otp/manager", icon: CheckSquare }],
};

const PORTAL_ORDER = [
  "commission",
  "leasing",
  "housingLeasing",
  "ranker",
  "ticketing",
  "surveillance",
  "leave",
  "scheduling",
  "reporting",
  "recon",
];

const MASTER_PORTAL_GROUPS: Record<string, Group> = {
  commission: {
    title: "Sales Points",
    icon: DollarSign,
    items: [
      { title: "Dashboard", url: "/sales-points/dashboard", icon: BarChart3 },
      { title: "Sales Points", url: "/sales-points/my-sales-points", icon: DollarSign },
      { title: "Daily Sales Points", url: "/sales-points/daily-sales-points", icon: CalendarDays },
      { title: "Sales Points Filters", url: "/sales-points/structure", icon: FileSpreadsheet },
      { title: "Privacy", url: "/sales-points/privacy", icon: LockKeyhole },
      { title: "Support", url: "/sales-points/support", icon: Contact },
      { title: "Houses", url: "/sales-points/houses", icon: Home },
    ],
  },
  leasing: {
    title: "Leasing",
    icon: FileText,
    items: [
      { title: "Dashboard", url: "/leasing/dashboard", icon: Milestone },
      { title: "Leasing View", url: "/leasing/leasing-view", icon: Eye },
      { title: "Manage Leasing", url: "/leasing/manage-leasing", icon: ClipboardList },
      { title: "Add Store", url: "/leasing/add-store", icon: StoreIcon },
      { title: "Rent Payment List", url: "/leasing/manage-rent-payment-list", icon: Receipt },
      {
        title: "Rent Payment Agreement",
        url: "/leasing/manage-rent-payment-agreement",
        icon: FileSignature,
      },
      {
        title: "Rent Agreement to Monthly Rent",
        url: "/leasing/rent-agreement-to-monthly-rent",
        icon: CalendarDays,
      },
      {
        title: "Lease Monitor",
        url: "/leasing/lease-monitor/next-month-rent-change",
        icon: TrendingUp,
        children: [
          {
            title: "Next Month Rent Change",
            url: "/leasing/lease-monitor/next-month-rent-change",
            icon: TrendingUp,
          },
          {
            title: "Lease Expiry Breakdown",
            url: "/leasing/lease-monitor/lease-expiry-breakdown",
            icon: AlertCircle,
          },
        ],
      },
      { title: "Reports", url: "/leasing/reports", icon: FileSpreadsheet },
      {
        title: "Bulk Upload",
        url: "/leasing/bulk-upload/rent",
        icon: Upload,
        children: [
          { title: "Rent", url: "/leasing/bulk-upload/rent", icon: DollarSign },
          { title: "Accounting", url: "/leasing/bulk-upload/accounting", icon: BarChart3 },
          { title: "Lease Details", url: "/leasing/bulk-upload/lease-details", icon: FileText },
        ],
      },
    ],
  },
  housingLeasing: {
    title: "Housing Leasing",
    icon: Home,
    items: [
      { title: "Dashboard", url: "/housing-leasing/dashboard", icon: Milestone },
      { title: "Manage Properties", url: "/housing-leasing/manage-properties", icon: Home },
      {
        title: "Manage Housing Leasing",
        url: "/housing-leasing/manage-housing-leasing",
        icon: ClipboardList,
      },
      {
        title: "Rent Payment List",
        url: "/housing-leasing/manage-rent-payment-list",
        icon: Receipt,
      },
      {
        title: "Rent Payment Agreement",
        url: "/housing-leasing/manage-rent-payment-agreement",
        icon: FileSignature,
      },
      {
        title: "Rent Agreement to Monthly Rent",
        url: "/housing-leasing/rent-agreement-to-monthly-rent",
        icon: CalendarDays,
      },
      {
        title: "Lease Monitor",
        url: "/housing-leasing/lease-monitor/next-month-rent-change",
        icon: TrendingUp,
        children: [
          {
            title: "Next Month Rent Change",
            url: "/housing-leasing/lease-monitor/next-month-rent-change",
            icon: TrendingUp,
          },
          {
            title: "Lease Expiry Breakdown",
            url: "/housing-leasing/lease-monitor/lease-expiry-breakdown",
            icon: AlertCircle,
          },
        ],
      },
      { title: "Reports", url: "/housing-leasing/reports", icon: FileSpreadsheet },
      { title: "Occupants", url: "/housing-leasing/occupants", icon: UsersIcon },
      { title: "Manage Utilities", url: "/housing-leasing/utilities", icon: Zap },
      {
        title: "Bulk Upload",
        url: "/housing-leasing/bulk-upload/rent",
        icon: Upload,
        children: [
          { title: "Rent", url: "/housing-leasing/bulk-upload/rent", icon: DollarSign },
          {
            title: "Accounting",
            url: "/housing-leasing/bulk-upload/accounting",
            icon: BarChart3,
          },
          {
            title: "Lease Details",
            url: "/housing-leasing/bulk-upload/lease-details",
            icon: FileText,
          },
          {
            title: "Utilities",
            url: "/housing-leasing/bulk-upload/utilities",
            icon: Zap,
          },
        ],
      },
    ],
  },
  ranker: {
    title: "Ranker",
    icon: Award,
    items: [
      { title: "Dashboard", url: "/ranker/dashboard", icon: LayoutDashboard },
      { title: "Standings", url: "/ranker/standings", icon: BarChart3 },
      { title: "Star Ranker", url: "/ranker/star-ranker", icon: Sparkles },
      { title: "Wall of Fame", url: "/ranker/wall-of-fame", icon: Trophy },
      { title: "Goals vs Achievement", url: "/ranker/goals-vs-achievement", icon: Target },
      { title: "Special Report", url: "/ranker/special-report", icon: FileSpreadsheet },
      { title: "Happening Board", url: "/ranker/happening-board", icon: CalendarDays },
      { title: "Criteria Details", url: "/ranker/criteria-details", icon: SlidersHorizontal },
      { title: "Rules", url: "/ranker/rules", icon: BookOpen },
      { title: "Ranker Upload", url: "/ranker/upload", icon: Upload },
    ],
  },
  ticketing: {
    title: "Ticketing",
    icon: TicketIcon,
    items: [
      { title: "Dashboard", url: "/ticketing/dashboard", icon: LayoutDashboard },
      { title: "Tickets", url: "/ticketing/tickets", icon: TicketCheck },
      { title: "Support Categories", url: "/ticketing/categories", icon: FolderKanban },
      { title: "External Team", url: "/ticketing/external", icon: Wrench },
    ],
  },
  surveillance: {
    title: "Surveillance",
    icon: Video,
    items: [
      { title: "Dashboard", url: "/surveillance/dashboard", icon: LayoutDashboard },
      { title: "Request Reports", url: "/surveillance/requests", icon: ClipboardCheck },
      { title: "Validate and Assign", url: "/surveillance/validate-and-assign", icon: UserCheck },
      { title: "Submit Report", url: "/surveillance/reports", icon: Video },
    ],
  },
  leave: {
    title: "Leave",
    icon: CalendarCheck,
    items: [
      { title: "Request Leave", url: "/leave/request", icon: CalendarPlus },
      { title: "Approve Leave", url: "/leave/approve", icon: CheckSquare },
    ],
  },
  scheduling: {
    title: "Scheduling",
    icon: CalendarDays,
    items: [
      { title: "My Schedule", url: "/scheduling/my-schedule", icon: CalendarDays },
      { title: "Team Schedule", url: "/scheduling/team", icon: Users },
      { title: "Upload Schedule", url: "/scheduling/upload", icon: Upload },
    ],
  },
  reporting: {
    title: "Reporting",
    icon: BarChart3,
    items: [
      { title: "PD Compensation", url: "/reporting/pd-compensation", icon: FileText },
      { title: "Store Wise PD", url: "/reporting/store-wise-pd-compensation", icon: FileText },
      { title: "Retention & Activation", url: "/reporting/retention-activation", icon: FileText },
      { title: "Profitability", url: "/reporting/profitability", icon: FileText },
    ],
  },
  recon: {
    title: "Recon",
    icon: Landmark,
    items: [
      { title: "Dashboard", url: "/recon/dashboard", icon: LayoutDashboard },
      { title: "Summary Report", url: "/recon/summary-report", icon: FileText },
      { title: "Sales Recon", url: "/recon/sales-recon", icon: Scale },
      { title: "Vendor Reports", url: "/recon/vendor-reports", icon: FileSpreadsheet },
      { title: "Manual Entries", url: "/recon/manual-entries", icon: ClipboardList },
      { title: "Uploader", url: "/recon/uploader", icon: Upload },
      { title: "Mapping", url: "/recon/mapping", icon: Link2 },
      { title: "Access Management", url: "/recon/access-management", icon: ShieldCheck },
    ],
  },
};

// Regular portals are filtered by assignedPortals and portalAccess. Manager-portal
// users additionally receive both OTP approval groups below.

const adminGroup: Group = {
  title: "User Manager",
  icon: UsersIcon,
  items: [
    { title: "Users", url: "/admin/users", icon: UsersIcon },
    {
      title: "Permissions",
      url: "/admin/permissions",
      icon: KeyRound,
      children: [
        { title: "Create", url: "/admin/permissions/create", icon: PlusCircle },
        { title: "Assign", url: "/admin/permissions/assign", icon: UserCheck },
      ],
    },
    { title: "Departments", url: "/admin/departments", icon: Briefcase },
    { title: "States", url: "/admin/states", icon: MapPin },
    { title: "Markets", url: "/admin/markets", icon: Network },
    { title: "Districts", url: "/admin/districts", icon: Building2 },
    { title: "Stores", url: "/admin/stores", icon: StoreIcon },
  ],
};

function CollapsibleGroupItem({
  item,
  isActive,
}: {
  item: Item;
  isActive: (p: string) => boolean;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const isChildActive =
    isActive(item.url) || (item.children?.some((c) => isActive(c.url)) ?? false);

  const [subOpen, setSubOpen] = useState<boolean>(isChildActive);

  useEffect(() => {
    if (isChildActive) {
      setSubOpen(true);
    }
  }, [isChildActive]);

  const handleLinkClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  if (item.children && item.children.length > 0) {
    return (
      <div className="space-y-0.5">
        <SidebarMenuItem>
          <button
            type="button"
            onClick={() => setSubOpen((prev) => !prev)}
            className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition hover:bg-sidebar-accent ${
              isChildActive
                ? "text-sidebar-accent-foreground font-semibold bg-sidebar-accent/50"
                : "text-sidebar-foreground"
            }`}
          >
            <div className="flex items-center gap-2">
              <item.icon className="h-4 w-4" />
              <span>{item.title}</span>
            </div>
            {subOpen ? (
              <ChevronUp className="h-3.5 w-3.5 opacity-70" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            )}
          </button>
        </SidebarMenuItem>

        {subOpen && (
          <div className="ml-3.5 border-l border-sidebar-border/80 pl-2 space-y-0.5 py-0.5 animate-fade-in">
            {item.children.map((child) => (
              <SidebarMenuItem key={child.url}>
                <SidebarMenuButton asChild isActive={isActive(child.url)} size="sm">
                  <Link
                    to={child.url}
                    onClick={handleLinkClick}
                    className="flex items-center gap-2 text-xs py-1"
                  >
                    {child.icon && <child.icon className="h-3.5 w-3.5" />}
                    <span>{child.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <SidebarMenuItem key={item.url}>
      <SidebarMenuButton asChild isActive={isActive(item.url)} size="sm">
        <Link to={item.url} onClick={handleLinkClick} className="flex items-center gap-2">
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{item.title}</span>
          {typeof item.badge === "number" && item.badge > 0 && (
            <span className="ml-auto min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] font-medium leading-4 text-destructive-foreground">
              {item.badge > 99 ? "99+" : item.badge}
            </span>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function CollapsibleGroup({
  group,
  collapsed,
  isActive,
  active,
  open,
  onToggle,
}: {
  group: Group;
  collapsed: boolean;
  isActive: (p: string) => boolean;
  active: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const Icon = group.icon;

  const handleLinkClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  if (collapsed) {
    return (
      <SidebarMenu>
        {group.items.map((item) => {
          const isItemActive =
            isActive(item.url) || (item.children?.some((c) => isActive(c.url)) ?? false);
          return (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton asChild isActive={isItemActive} tooltip={item.title}>
                <Link
                  to={item.children ? item.children[0].url : item.url}
                  onClick={handleLinkClick}
                  className="flex items-center gap-2"
                >
                  <item.icon className="h-4 w-4" />
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    );
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <button
          type="button"
          onClick={onToggle}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition hover:bg-sidebar-accent ${active ? "text-sidebar-accent-foreground font-semibold" : "text-sidebar-foreground"}`}
        >
          <Icon className="h-4 w-4" />
          <span className="flex-1 text-left">{group.title}</span>
          {open ? (
            <ChevronUp className="h-4 w-4 opacity-70" />
          ) : (
            <ChevronDown className="h-4 w-4 opacity-70" />
          )}
        </button>
      </SidebarMenuItem>

      {open && (
        <div className="ml-3 mt-0.5 border-l border-sidebar-border/70 pl-2 animate-fade-in space-y-0.5">
          {group.items.map((item) => (
            <CollapsibleGroupItem key={item.url} item={item} isActive={isActive} />
          ))}
        </div>
      )}
    </SidebarMenu>
  );
}

function getCurrentPortalRole(user: any, pathname: string): string {
  if (!user) return "—";

  const norm = (s: string) =>
    String(s || "")
      .toLowerCase()
      .replace(/[\s_-]/g, "");
  const first = norm(pathname.split("/")[1] || "");
  const currentPortal = first === "lease" ? "leasing" : first === "salespoints" ? "commission" : first;

  if (currentPortal && Array.isArray(user.portalAccess)) {
    const access = user.portalAccess.find((p: any) => {
      const pn = norm(p?.portalName || "");
      return (
        pn === currentPortal ||
        (currentPortal === "leave" && (pn.includes("leave") || pn.includes("attendance"))) ||
        (currentPortal === "commission" && pn.includes("commiss")) ||
        (currentPortal === "scheduling" && (pn.includes("schedul") || pn.includes("attendance"))) ||
        (currentPortal === "ticketing" && pn.includes("ticket")) ||
        (currentPortal === "surveillance" && (pn.includes("surveil") || pn === "surveillance")) ||
        (currentPortal === "leasing" && pn.includes("leas")) ||
        (currentPortal === "housingleasing" && pn.includes("housingleas")) ||
        (currentPortal === "ranker" && pn.includes("rank")) ||
        (currentPortal === "reporting" && pn.includes("report")) ||
        (currentPortal === "recon" && pn.includes("recon")) ||
        (currentPortal === "chat" && (pn.includes("chat") || pn.includes("team"))) ||
        (currentPortal === "admin" &&
          (pn.includes("admin") || pn.includes("user") || pn.includes("management")))
      );
    });
    if (access?.roleName) {
      return access.roleName;
    }
  }

  if (Array.isArray(user.portalAccess) && user.portalAccess.length > 0) {
    return user.portalAccess[0].roleName;
  }

  return user.roleName || user.role || "—";
}

function formatRoleName(roleStr: string): string {
  if (!roleStr) return "—";

  let spaced = roleStr.replace(/([A-Z])/g, " $1").replace(/_/g, " ");
  spaced = spaced.replace(/(?<!\s)(manager)/i, " Manager");

  return spaced
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function AppSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { user: authUser, permissions } = useAuth();
  const reconAccess = useReconAccess();
  const location = useLocation();
  const pathname = location.pathname;
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  // Follow the active route whenever navigation changes so only the active group stays open.
  useEffect(() => {
    setOpenGroup(null);
  }, [pathname]);

  // "Shared with me" (Surveillance requests shared from Validate & Assign)
  // only appears once something has actually been shared with this user -
  // most recipients have no Surveillance portal, so this is their way in.
  const [sharedWithMeCount, setSharedWithMeCount] = useState(0);
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    surveillanceService
      .getSharedWithMeCount()
      .then((count) => {
        if (!cancelled) setSharedWithMeCount(count);
      })
      .catch(() => {
        /* no shares / endpoint unavailable - just hide the link */
      });
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  useEffect(() => {
    if (!authUser || !hasPortalAccess(authUser, "chat")) {
      setChatUnreadCount(0);
      return;
    }

    let cancelled = false;
    const handleUnreadUpdate = (event: Event) => {
      const value = Number((event as CustomEvent).detail);
      if (Number.isFinite(value)) {
        setChatUnreadCount(value);
      }
    };

    window.addEventListener("chat:unread-count", handleUnreadUpdate);

    getChatConversationsService()
      .then((response) => {
        if (cancelled) return;
        const unreadCount = response.data.reduce((sum, row) => sum + getUnreadCount(row), 0);
        setChatUnreadCount(unreadCount);
      })
      .catch(() => {
        // Keep the existing unread count if the request fails.
      });

    return () => {
      cancelled = true;
      window.removeEventListener("chat:unread-count", handleUnreadUpdate);
    };
  }, [authUser]);

  const isActive = (p: string) => {
    if (p === "/chat") {
      return (
        (pathname === "/chat" || pathname.startsWith("/chat/")) &&
        !TEAM_CHAT_SUBROUTE_PREFIXES.some(
          (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
        )
      );
    }
    return pathname === p || pathname.startsWith(p + "/");
  };
  const groupActive = (g: Group) =>
    g.title === TEAM_CHAT_GROUP_TITLE
      ? pathname === "/chat" || pathname.startsWith("/chat/")
      : g.items.some((i) => isActive(i.url) || (i.children?.some((c) => isActive(c.url)) ?? false)) ||
        (g.title === "Surveillance" && pathname.startsWith("/surveillance/"));
  // Unified accordion: only one group (Team Chat or a portal) can be open at a time.
  // `null` means follow the active route.
  const isGroupOpen = (g: Group) => (openGroup === null ? groupActive(g) : openGroup === g.title);
  const toggleGroup = (g: Group) => setOpenGroup(isGroupOpen(g) ? "" : g.title);

  let storedUser: any = null;
  try {
    const raw = localStorage.getItem("user");
    if (raw) storedUser = JSON.parse(raw);
  } catch {
    /* ignore */
  }

  const user = authUser || storedUser;
  if (!user) return null;

  const rawRole = getCurrentPortalRole(user, pathname);
  const formattedRole = formatRoleName(rawRole);

  const nameParts = (user.fullName || "User").trim().split(/\s+/);
  const initials =
    nameParts.length > 1
      ? `${nameParts[0]?.[0] || ""}${nameParts[nameParts.length - 1]?.[0] || ""}`
      : `${nameParts[0]?.[0] || ""}${nameParts[0]?.[1] || ""}`;

  // 3. 🌟 Dynamic Portals Matching Logic (Only show portals explicitly granted)
  const allowedPortalsList: string[] = Array.isArray(user.assignedPortals)
    ? user.assignedPortals
    : Array.isArray(storedUser?.assignedPortals)
      ? storedUser.assignedPortals
      : [];

  const portalAccessList: Array<{ portalName?: string; roleName?: string }> = Array.isArray(
    user.portalAccess,
  )
    ? user.portalAccess
    : Array.isArray(storedUser?.portalAccess)
      ? storedUser.portalAccess
      : [];

  const norm = (s: string) =>
    String(s || "")
      .toLowerCase()
      .replace(/[\s_-]/g, "");

  const isChatAdmin = [...(user?.roles || []), user?.role].some(
    (role) => String(role).toLowerCase() === "chatadmin",
  );

  const teamChatGroup: Group = {
    title: TEAM_CHAT_GROUP_TITLE,
    icon: MessagesSquare,
    items: [
      {
        title: "Conversations",
        url: "/chat",
        icon: MessageCircle,
        badge: chatUnreadCount,
      },
      { title: "Groups", url: "/chat/groups/new", icon: UsersRound },
      { title: "Calls", url: "/chat/calls", icon: Phone },
      { title: "Media", url: "/chat/media", icon: Paperclip },
      { title: "Notes", url: "/chat/notes", icon: StickyNote },
      ...(isChatAdmin ? [{ title: "Admin", url: "/chat/admin", icon: Shield }] : []),
    ],
  };

  const workspaceItems = [
    ...topItems.filter((item) => {
      if (item.url === "/ai-chat" && !SHOW_AI_CHAT_MENU_ITEM) return false;
      if (item.url === "/chat" && !hasPortalAccess(user, "chat")) return false;
      return true;
    }),
    ...(sharedWithMeCount > 0
      ? [{ title: "Shared with me", url: SHARED_SURVEILLANCE_BASE, icon: Share2 }]
      : []),
  ];

  const isPortalAllowed = (portalKey: string): boolean => {
    const target = norm(portalKey);

    // 1. Check assignedPortals list
    const inAssigned = allowedPortalsList.some((p: string) => {
      const pNorm = norm(p);
      return (
        pNorm === target ||
        (target === "leave" && (pNorm.includes("leave") || pNorm.includes("attendance"))) ||
        (target === "scheduling" && (pNorm.includes("schedul") || pNorm.includes("attendance"))) ||
        (target === "ticketing" && pNorm.includes("ticket")) ||
        (target === "surveillance" && (pNorm.includes("surveil") || pNorm === "surveillance")) ||
        (target === "leasing" && pNorm.includes("leas")) ||
        (target === "housingleasing" && pNorm.includes("housingleas")) ||
        (target === "commission" && pNorm.includes("commiss")) ||
        (target === "ranker" && pNorm.includes("rank")) ||
        (target === "reporting" && pNorm.includes("report")) ||
        (target === "recon" && pNorm.includes("recon"))
      );
    });
    if (inAssigned) return true;

    // 2. Check portalAccess list
    const inAccess = portalAccessList.some((p: any) => {
      const pNorm = norm(p?.portalName || "");
      return (
        pNorm === target ||
        (target === "leave" && (pNorm.includes("leave") || pNorm.includes("attendance"))) ||
        (target === "scheduling" && (pNorm.includes("schedul") || pNorm.includes("attendance"))) ||
        (target === "ticketing" && pNorm.includes("ticket")) ||
        (target === "surveillance" && (pNorm.includes("surveil") || pNorm === "surveillance")) ||
        (target === "leasing" && pNorm.includes("leas")) ||
        (target === "housingleasing" && pNorm.includes("housingleas")) ||
        (target === "commission" && pNorm.includes("commiss")) ||
        (target === "ranker" && pNorm.includes("rank")) ||
        (target === "reporting" && pNorm.includes("report")) ||
        (target === "recon" && pNorm.includes("recon"))
      );
    });
    return inAccess;
  };

  const getPortalRole = (portalKey: string): string => {
    const target = norm(portalKey);
    const access = portalAccessList.find((p) => {
      const pNorm = norm(p?.portalName || "");
      return (
        pNorm === target ||
        (target === "leave" && (pNorm.includes("leave") || pNorm.includes("attendance"))) ||
        (target === "scheduling" && (pNorm.includes("schedul") || pNorm.includes("attendance"))) ||
        (target === "ticketing" && pNorm.includes("ticket")) ||
        (target === "surveillance" && (pNorm.includes("surveil") || pNorm === "surveillance")) ||
        (target === "leasing" && pNorm.includes("leas")) ||
        (target === "housingleasing" && pNorm.includes("housingleas")) ||
        (target === "commission" && pNorm.includes("commiss")) ||
        (target === "ranker" && pNorm.includes("rank")) ||
        (target === "reporting" && pNorm.includes("report")) ||
        (target === "recon" && pNorm.includes("recon"))
      );
    });
    return access?.roleName?.toLowerCase() ?? "";
  };

  const leasingShowKeyAllows = (url: string): boolean => {
    const permKey = LEASING_PAGE_PERMISSION_KEYS[url];
    if (!permKey) return true;
    const entry = permissions.find((p) => p.permissionKey === permKey);
    return (entry?.accessLevel ?? "hide") !== "hide";
  };

  const housingLeasingShowKeyAllows = (url: string): boolean => {
    const permKey = HOUSING_LEASING_PAGE_PERMISSION_KEYS[url];
    if (!permKey) return true;
    const entry = permissions.find((p) => p.permissionKey === permKey);
    return (entry?.accessLevel ?? "hide") !== "hide";
  };

  const filterMasterGroup = (key: string, master: Group): Group => {
    if (key === "leasing") {
      const items = master.items
        .map((item): Item | null => {
          if (item.children) {
            const children = item.children.filter((c) => leasingShowKeyAllows(c.url));
            if (children.length === 0) return null;
            return { ...item, children, url: children[0].url };
          }
          return leasingShowKeyAllows(item.url) ? item : null;
        })
        .filter((i): i is Item => i !== null);
      return { ...master, items };
    }

    if (key === "housingLeasing") {
      const items = master.items
        .map((item): Item | null => {
          if (item.children) {
            const children = item.children.filter((c) => housingLeasingShowKeyAllows(c.url));
            if (children.length === 0) return null;
            return { ...item, children, url: children[0].url };
          }
          return housingLeasingShowKeyAllows(item.url) ? item : null;
        })
        .filter((i): i is Item => i !== null);
      return { ...master, items };
    }

    if (key === "recon") {
      return {
        ...master,
        items: master.items.filter((i) => (i.url === "/recon/access-management" ? reconAccess.isAdmin : !reconAccess.loaded || reconAccess.canViewAny(RECON_PAGE_URLS[i.url]))),
      };
    }

    // Commission Dashboard only visible to admin role in commission portal
    if (key === "commission") {
      const roleInCommission = getPortalRole("commission");
      const isCommAdmin = roleInCommission.includes("admin");
      if (isCommAdmin) {
        return {
          ...master,
          items: master.items.filter(
            (i) => i.url !== "/sales-points/my-sales-points" && i.url !== "/sales-points/houses",
          ),
        };
      }
      return {
        ...master,
        items: master.items.filter(
          (i) =>
            i.url !== "/sales-points/dashboard" &&
            i.url !== "/sales-points/daily-sales-points" &&
            i.url !== "/sales-points/structure",
        ),
      };
    }

    // Leave Portal: "Request Leave" for user/employee role, "Approve Leave" for managers/admin
    if (key === "leave") {
      const roleStr = (getPortalRole("leave") || user.roleName || user.role || "user")
        .toLowerCase()
        .replace(/[\s_-]/g, "");

      const isUserRole = roleStr === "user" || roleStr === "employee";
      const isManager =
        !isUserRole &&
        (roleStr.includes("manager") ||
          roleStr.includes("admin") ||
          roleStr.includes("supervisor") ||
          roleStr.includes("director") ||
          roleStr.includes("lead") ||
          roleStr.includes("market") ||
          roleStr.includes("state") ||
          roleStr.includes("store") ||
          roleStr.includes("district") ||
          roleStr !== "user");

      return {
        ...master,
        items: isManager
          ? master.items.filter((i) => i.url === "/leave/approve")
          : master.items.filter((i) => i.url === "/leave/request"),
      };
    }

    // Scheduling Portal: everyone gets My Schedule; MM/DM also Team Schedule;
    // back office/admin also Upload. The API enforces the same scope server-side.
    if (key === "scheduling") {
      const scope = getSchedulingScope(getPortalRole("scheduling") || user.roleName || user.role);
      return {
        ...master,
        items: master.items.filter(
          (i) =>
            i.url === "/scheduling/my-schedule" ||
            (i.url === "/scheduling/team" && scope !== "self") ||
            (i.url === "/scheduling/upload" && scope === "all"),
        ),
      };
    }

    // Surveillance Portal Role-Wise Categorization:
    // - admin: Dashboard + Request Reports + Validate and Assign + Submit Report (all 4 pages)
    // - surveillance_manager: Dashboard + Request Reports + Validate and Assign (3 pages)
    // - state_manager, market_manager, district_manager: Request Reports only (1 page)
    // - surveillance_agent: Submit Report only (1 page)
    // - All other roles: No Access (/surveillance/no-access)
    if (key === "surveillance") {
      const survRole = getSurveillanceRole(user);
      const filteredItems = master.items.filter((i) => {
        if (i.url === "/surveillance/dashboard") {
          return canAccessSurveillanceDashboard(survRole);
        }
        if (i.url === "/surveillance/requests") {
          return canRequestSurveillance(survRole);
        }
        if (i.url === "/surveillance/validate-and-assign") {
          return canValidateSurveillance(survRole);
        }
        if (i.url === "/surveillance/reports") {
          return canAccessSurveillanceReports(survRole);
        }
        return false;
      });

      if (filteredItems.length === 0) {
        return {
          ...master,
          items: [
            {
              title: "No Access",
              url: "/surveillance/no-access",
              icon: ShieldCheck,
            },
          ],
        };
      }

      return {
        ...master,
        items: filteredItems,
      };
    }

    // Ranker portal: upload tools are admin-only.
    if (key === "ranker") {
      const rankerRole = getPortalRole("ranker").toLowerCase().replace(/[\s_-]/g, "");
      const isRankerAdmin = rankerRole === "admin" || rankerRole === "superadmin";
      return {
        ...master,
        items: isRankerAdmin
          ? master.items
          : master.items.filter((i) => i.url !== "/ranker/upload"),
      };
    }

    return master;
  };

  const dynamicPortalGroups: Group[] = PORTAL_ORDER.filter((key) => isPortalAllowed(key))
    .map((key) => {
      const master = MASTER_PORTAL_GROUPS[key];
      if (!master) return undefined;
      return filterMasterGroup(key, master);
    })
    .filter((g: Group | undefined): g is Group => Boolean(g && g.items.length > 0));

  const otpGroups = hasOtpAccess(permissions, "manager", user) ? [otpManagerGroup] : [];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="relative overflow-hidden border-b border-sidebar-border">
        <div className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-primary/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-6 h-20 w-20 rounded-full bg-primary/10 blur-2xl" />
        <div className="relative flex items-center gap-2 px-1.5 py-2.5">
          <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg overflow-hidden shadow-sm">
            <img src="/favicon.svg" alt="Active8 Wireless" className="h-full w-full object-cover" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate font-display text-[13px] font-semibold text-sidebar-foreground">
                Company Portal
              </div>
              <div className="truncate text-[10px] text-sidebar-foreground/70">
                Management Information System
              </div>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-1 pb-4">
        {/* Workspace Group */}
        <SidebarGroup>
          {!collapsed && <SidebarGroupLabel>Workspace</SidebarGroupLabel>}
          <SidebarGroupContent>
            {workspaceItems.map((item) =>
              item.url === "/chat" ? (
                <CollapsibleGroup
                  key={item.title}
                  group={teamChatGroup}
                  collapsed={collapsed}
                  isActive={isActive}
                  active={groupActive(teamChatGroup)}
                  open={isGroupOpen(teamChatGroup)}
                  onToggle={() => toggleGroup(teamChatGroup)}
                />
              ) : (
                <SidebarMenu key={item.title}>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                      <Link
                        to={item.url}
                        onClick={() => {
                          if (isMobile) setOpenMobile(false);
                        }}
                        className="flex items-center gap-2"
                      >
                        <item.icon className="h-4 w-4" />
                        {!collapsed && <span>{item.title}</span>}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              ),
            )}
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Portals Group */}
        {otpGroups.length > 0 && (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel>OTP Approvals</SidebarGroupLabel>}
            <SidebarGroupContent>
              {otpGroups.map((g) => (
                <CollapsibleGroup
                  key={g.title}
                  group={g}
                  collapsed={collapsed}
                  isActive={isActive}
                  active={groupActive(g)}
                  open={isGroupOpen(g)}
                  onToggle={() => toggleGroup(g)}
                />
              ))}
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {dynamicPortalGroups.length > 0 && (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel>Portals</SidebarGroupLabel>}
            <SidebarGroupContent>
              {dynamicPortalGroups.map((g: Group) => (
                <CollapsibleGroup
                  key={g.title}
                  group={g}
                  collapsed={collapsed}
                  isActive={isActive}
                  active={groupActive(g)}
                  open={isGroupOpen(g)}
                  onToggle={() => toggleGroup(g)}
                />
              ))}
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Administration Group */}
        {user.allowedUserManagement === true && (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel>Administration</SidebarGroupLabel>}
            <SidebarGroupContent>
              <CollapsibleGroup
                group={adminGroup}
                collapsed={collapsed}
                isActive={isActive}
                active={groupActive(adminGroup)}
                open={isGroupOpen(adminGroup)}
                onToggle={() => toggleGroup(adminGroup)}
              />
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* MIS Static Pages - Below User Management */}
        <SidebarGroup>
          {!collapsed && <SidebarGroupLabel>MIS</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/mis/privacy")} tooltip="Privacy">
                  <Link
                    to="/mis/privacy"
                    onClick={() => {
                      if (isMobile) setOpenMobile(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <LockKeyhole className="h-4 w-4" />
                    {!collapsed && <span>Privacy</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/mis/support")} tooltip="Support">
                  <Link
                    to="/mis/support"
                    onClick={() => {
                      if (isMobile) setOpenMobile(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Contact className="h-4 w-4" />
                    {!collapsed && <span>Support</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {canAccessAddDevices(user?.email) && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive("/mis/add-devices")}
                    tooltip="Add Devices"
                  >
                    <Link
                      to="/mis/add-devices"
                      onClick={() => {
                        if (isMobile) setOpenMobile(false);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Smartphone className="h-4 w-4" />
                      {!collapsed && <span>Add Devices</span>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border/60 py-2.5 px-3">
        <div className="flex items-center justify-center select-none tracking-tight">
          {collapsed ? (
            <span title="Version 3.3.1" className="text-[10px]">
              v3.3.1
            </span>
          ) : (
            <span className="text-[14px] text-white font-medium">Version - 3.3.1</span>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
