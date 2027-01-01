import { Navigate, Route, Routes, Outlet } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useEffect, type ReactNode } from "react";
import { RankerUserAccessModal } from "@/components/ranker/RankerUserAccessModal";
import { useRankerAuth } from "@/services/portals/ranker/ranker-auth";
import { getStoredPermissions, getStoredUser } from "@/lib/api/client";
import { invalidateAuthSession, peekValidAuthToken } from "@/lib/auth-session";
import { hasOtpAccess } from "@/lib/otp-access";
import PublicPrivacyPage from "@/pages/public/PublicPrivacyPage";
import PublicContactPage from "@/pages/public/PublicContactPage";

// ---------- Authentication ---------- //
import AppLayout from "@/pages/shell/AppLayout";
import LoginPage from "@/pages/auth/LoginPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/auth/ResetPasswordPage";
import Setup2FAPage from "@/pages/auth/Setup2FAPage";
import Verify2FAPage from "@/pages/auth/Verify2FAPage";
import Reset2FAPage from "@/pages/auth/Reset2FAPage";

// ---------- Application Dashboard ---------- //
import AiChatPage from "@/pages/ai-chat/AiChatPage";
import ChatSystem from "@/pages/team-chat/ChatSystem";
import SettingsPage from "@/pages/settings/SettingsPage";

// ---------- Ticketing Portal ---------- //
import TicketingDashboardPage from "@/pages/portals/ticketing/DashboardPage";
import TicketsPage from "@/pages/portals/ticketing/TicketsPage";
import TicketDetailPage from "@/pages/portals/ticketing/TicketDetailPage";
import SupportCategoriesPage from "@/pages/portals/ticketing/SupportCategoriesPage";
import ExternalPage from "@/pages/portals/ticketing/ExternalPage";

// ---------- Reporting Portal ---------- //
import ReportingDashboard from "@/pages/portals/reporting/Dashboard";

// ---------- Commission Portal ---------- //
import CommissionDashboardPage from "@/pages/portals/commission/DashboardPage";
import CommissionPage from "@/pages/portals/commission/CommissionPage";
import DailyCommissionFilterPage from "@/pages/portals/commission/DailyCommissionFilterPage";
import Support from "@/pages/portals/commission/Support";
import Privacy from "@/pages/portals/commission/Privacy";
import HousesPage from "@/pages/portals/commission/HousesPage";

// ---------- Ranker Portal ---------- //
import RankerDashboardPage from "@/pages/portals/ranker/DashboardPage";
import StandingsPage from "@/pages/portals/ranker/Standings";
import StandingsDetailPage from "@/pages/portals/ranker/StandingsDetail";
import StarRankerPage from "@/pages/portals/ranker/StarRankerPage";
import WallOfFamePage from "@/pages/portals/ranker/WallOfFamePage";
import GoalsVsAchievementPage from "@/pages/portals/ranker/GoalsVsAchievementPage";
import SpecialReportPage from "@/pages/portals/ranker/SpecialReportPage";
import HappeningBoardPage from "@/pages/portals/ranker/HappeningBoardPage";
import RulesPage from "@/pages/portals/ranker/RulesPage";
import CriteriaDetailsPage from "@/pages/portals/ranker/CriteriaDetailsPage";
import RankerUploadPage from "@/pages/portals/ranker/RankerUploadPage";

// ---------- Leasing Portal ---------- //
import LeasingDashboardPage from "@/pages/portals/leasing/DashboardPage";
import LeasingViewPage from "@/pages/portals/leasing/LeasingViewPage";
import ManageRentPaymentListPage from "@/pages/portals/leasing/ManageRentPaymentListPage";
import ManageRentPaymentAgreementPage from "@/pages/portals/leasing/ManageRentPaymentAgreementPage";
import RentAgreement2MonthlyRentPage from "@/pages/portals/leasing/RentAgreement2MonthlyRentPage";
import UpcomingRentChangesPage from "@/pages/portals/leasing/UpcomingRentChangesPage";
import LeaseExpiryBreakdownPage from "@/pages/portals/leasing/LeaseExpiryBreakdownPage";
import LeasingReportsPage from "@/pages/portals/leasing/ReportsPage";
import BulkUploadRentPage from "@/pages/portals/leasing/BulkUploadRentPage";
import BulkUploadAccountingPage from "@/pages/portals/leasing/BulkUploadAccountingPage";
import BulkUploadLeaseDetailsPage from "@/pages/portals/leasing/BulkUploadLeaseDetailsPage";
import ManageLeasingPage from "@/pages/portals/leasing/ManageLeasingPage";
import AddStorePage from "@/pages/portals/leasing/AddStorePage";
import LeasingDetailedPage from "@/pages/portals/leasing/LeasingDetailedPage";

// ---------- Housing Leasing Portal ---------- //
import HousingLeasingDashboardPage from "@/pages/portals/housing-leasing/DashboardPage";
import ManagePropertiesPage from "@/pages/portals/housing-leasing/ManagePropertiesPage";
import ManageHousingLeasingPage from "@/pages/portals/housing-leasing/ManageHousingLeasingPage";
import HousingLeasingDetailedPage from "@/pages/portals/housing-leasing/HousingLeasingDetailedPage";
import HousingOccupantsPage from "@/pages/portals/housing-leasing/HousingOccupantsPage";
import HousingManageRentPaymentListPage from "@/pages/portals/housing-leasing/ManageRentPaymentListPage";
import HousingManageRentPaymentAgreementPage from "@/pages/portals/housing-leasing/ManageRentPaymentAgreementPage";
import HousingRentAgreement2MonthlyRentPage from "@/pages/portals/housing-leasing/RentAgreement2MonthlyRentPage";
import HousingUpcomingRentChangesPage from "@/pages/portals/housing-leasing/UpcomingRentChangesPage";
import HousingLeaseExpiryBreakdownPage from "@/pages/portals/housing-leasing/HousingLeaseExpiryBreakdownPage";
import HousingLeasingReportsPage from "@/pages/portals/housing-leasing/ReportsPage";
import HousingBulkUploadRentPage from "@/pages/portals/housing-leasing/BulkUploadRentPage";
import HousingBulkUploadAccountingPage from "@/pages/portals/housing-leasing/BulkUploadAccountingPage";
import HousingBulkUploadLeaseDetailsPage from "@/pages/portals/housing-leasing/BulkUploadLeaseDetailsPage";
import ManageUtilitiesPage from "@/pages/portals/housing-leasing/ManageUtilitiesPage";
import BulkUploadUtilitiesPage from "@/pages/portals/housing-leasing/BulkUploadUtilitiesPage";

// ---------- Leave Portal ---------- //
import RequestLeavePage from "@/pages/portals/leave-management/RequestLeave";
import ApproveLeavePage from "@/pages/portals/leave-management/ApproveLeave";

// ---------- Scheduling Portal ---------- //
import MySchedulePage from "@/pages/portals/scheduling/MySchedulePage";
import TeamSchedulePage from "@/pages/portals/scheduling/TeamSchedulePage";
import UploadSchedulePage from "@/pages/portals/scheduling/UploadSchedulePage";

// ---------- Surveillance Portal ---------- //
import SurveillanceDashboardPage from "@/pages/portals/surveillance/SurveillanceDashboardPage";
import ReportRequestsPage from "@/pages/portals/surveillance/ReportRequestsPage";
import ValidateAndAssignPage from "@/pages/portals/surveillance/ValidateAndAssignPage";
import SurveillanceAgentsPage from "@/pages/portals/surveillance/SurveillanceAgentsPage";
import SurveillanceReportsPage from "@/pages/portals/surveillance/SurveillanceReportsPage";
import RequestedSurveillanceReportPage from "@/pages/portals/surveillance/RequestedSurveillanceReportPage";
import RequestedSurveillanceSummaryPage from "@/pages/portals/surveillance/RequestedSurveillanceSummaryPage";
import SubmittedSurveillanceReportPage from "@/pages/portals/surveillance/SubmittedSurveillanceReportPage";
import SurveillanceReportReviewPage from "@/pages/portals/surveillance/SurveillanceReportReviewPage";
import SurveillanceNoAccessPage from "@/pages/portals/surveillance/SurveillanceNoAccessPage";
import {
  getSurveillanceRole,
  canAccessSurveillanceDashboard,
  canRequestSurveillance,
  canValidateSurveillance,
  canAccessSurveillanceReports,
  getSurveillanceDefaultRoute,
  SHARED_SURVEILLANCE_BASE,
} from "@/services/portals/surveillance/types";

// ---------- Recon Portal ---------- //
import SummaryReportPage from "@/pages/portals/recon/SummaryReportPage";
import ReconDashboardPage from "@/pages/portals/recon/ReconDashboardPage";
import SalesReconPage from "@/pages/portals/recon/SalesReconPage";
import LoomisReportPage from "@/pages/portals/recon/LoomisReportPage";
import SalesReportPage from "@/pages/portals/recon/SalesReportPage";
import CardPointerPage from "@/pages/portals/recon/CardPointerPage";
import ReconUploaderPage from "@/pages/portals/recon/ReconUploaderPage";
import ReconMappingPage from "@/pages/portals/recon/ReconMappingPage";
import ReconDataPage from "@/pages/portals/recon/ReconDataPage";
import ReconManualEntryPage from "@/pages/portals/recon/ReconManualEntryPage";
import ReconAccessPage from "@/pages/portals/recon/ReconAccessPage";
import { ReconPage, ReconPageGuard, SALES_RECON_PAGE_IDS } from "@/pages/portals/recon/useReconAccess";

// ---------- User manager ---------- //
import UsersPage from "@/pages/user-manager/UsersPage";
import UserDetailPage from "@/pages/user-manager/UserDetailPage";
import DepartmentsPage from "@/pages/user-manager/DepartmentsPage";
import DistrictsPage from "@/pages/user-manager/DistrictsPage";
import DistrictDetailPage from "@/pages/user-manager/DistrictDetailPage";
import StatesPage from "@/pages/user-manager/StatesPage";
import MarketsPage from "@/pages/user-manager/MarketsPage";
import MarketDetailPage from "@/pages/user-manager/MarketDetailPage";
import StoresPage from "@/pages/user-manager/StoresPage";
import StoreDetailPage from "@/pages/user-manager/StoreDetailPage";
import CreatePermissionPage from "@/pages/user-manager/permissions/CreatePermissionPage";
import AssignPermissionsPage from "@/pages/user-manager/permissions/AssignPermissionsPage";
import MisPrivacyPage from "@/pages/mis/MisPrivacyPage";
import MisSupportPage from "@/pages/mis/MisSupportPage";
import AddDevicesPage from "@/pages/mis/AddDevicesPage";
import { canAccessAddDevices } from "@/lib/device-access";
import { isCommissionAdmin, isCommissionUserRole } from "@/lib/commission-access";
import NotFoundInApp from "@/pages/shell/NotFoundInApp";
import ComingSoon from "@/pages/shell/ComingSoon";
import ReportingApp from "./pages/portals/reporting/ReportingApp";
import StoreWisePdCompensationPage from "./pages/portals/reporting/store-wise-pd-compensation/page";
import RetentionActivationPage from "./pages/portals/reporting/retention-activation/page";
import ProfitabilityPage from "./pages/portals/reporting/profitability/page";
import OtpApprovalPage from "@/pages/portals/otp/OtpApprovalPage";

// Default landing page while AI Chat is temporarily hidden from navigation.
const DEFAULT_LANDING_ROUTE = "/chat";
const NO_CHAT_ACCESS_FALLBACK_ROUTE = "/settings";

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const token = peekValidAuthToken();
  const hasStoredUser = Boolean(token && getStoredUser());

  useEffect(() => {
    if (token && !hasStoredUser) invalidateAuthSession({ reason: "missing-user" });
    else if (!token && user) invalidateAuthSession({ reason: "missing-token" });
  }, [hasStoredUser, token, user]);

  if (!user || !token || !hasStoredUser) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Restricts Sales Points admin pages to the 'admin' role in the commission portal. */
function CommissionAdminOnly({ children }: { children: ReactNode }) {
  const { user: authUser } = useAuth();
  const currentUser = authUser || getStoredUser();
  if (!isCommissionAdmin(currentUser)) {
    return <Navigate to="/sales-points/my-sales-points" replace />;
  }
  return <>{children}</>;
}

/** Restricts non-personal Sales Points pages (such as Houses) from the standard 'user' role. */
function CommissionNonUserOnly({ children }: { children: ReactNode }) {
  const { user: authUser } = useAuth();
  const currentUser = authUser || getStoredUser();
  if (isCommissionUserRole(currentUser)) {
    return <Navigate to="/sales-points/my-sales-points" replace />;
  }
  return <>{children}</>;
}

/** Check whether user has manager / supervisor privileges for leave portal */
function isLeaveManager(): boolean {
  try {
    const raw = window.localStorage.getItem("user");
    if (raw) {
      const u = JSON.parse(raw);
      const access = Array.isArray(u?.portalAccess) ? u.portalAccess : [];
      const leaveAccess = access.find((p: any) => p?.portalName?.toLowerCase() === "leave");
      const roleStr = (leaveAccess?.roleName || u?.roleName || u?.role || "user")
        .toLowerCase()
        .replace(/[\s_-]/g, "");

      // If role is explicitly 'user' or 'employee', they only get Request Leave
      if (roleStr === "user" || roleStr === "employee") {
        return false;
      }

      // Admin or any manager (marketManager, stateManager, storeManager, districtManager, etc.) gets Approve Leave
      return (
        roleStr.includes("manager") ||
        roleStr.includes("admin") ||
        roleStr.includes("supervisor") ||
        roleStr.includes("director") ||
        roleStr.includes("lead") ||
        roleStr.includes("market") ||
        roleStr.includes("state") ||
        roleStr.includes("store") ||
        roleStr.includes("district") ||
        roleStr !== "user"
      );
    }
  } catch {
    /* ignore */
  }
  return false;
}

function LeaveDashboardRedirect() {
  const isMgr = isLeaveManager();
  return <Navigate to={isMgr ? "/leave/approve" : "/leave/request"} replace />;
}

function LeaveRequestOnly({ children }: { children: ReactNode }) {
  const isMgr = isLeaveManager();
  if (isMgr) return <Navigate to="/leave/approve" replace />;
  return <>{children}</>;
}

function LeaveApproveOnly({ children }: { children: ReactNode }) {
  const isMgr = isLeaveManager();
  if (!isMgr) return <Navigate to="/leave/request" replace />;
  return <>{children}</>;
}

function SurveillanceDashboardOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = getSurveillanceRole(user);
  if (!canAccessSurveillanceDashboard(role)) {
    return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
  }
  return <>{children}</>;
}

function SurveillanceRequestsOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = getSurveillanceRole(user);
  if (!canRequestSurveillance(role)) {
    return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
  }
  return <>{children}</>;
}

function SurveillanceReportsAccessOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = getSurveillanceRole(user);
  if (!canAccessSurveillanceReports(role)) {
    return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
  }
  return <>{children}</>;
}

function SurveillanceValidateOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = getSurveillanceRole(user);
  if (!canValidateSurveillance(role)) {
    return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
  }
  return <>{children}</>;
}

function SurveillanceRedirect() {
  const { user } = useAuth();
  return <Navigate to={getSurveillanceDefaultRoute(user)} replace />;
}

function UserManagementOnly({ children }: { children: ReactNode }) {
  let isAllowed = false;
  try {
    const raw = window.localStorage.getItem("user");
    if (raw) {
      const u = JSON.parse(raw);
      isAllowed = Boolean(u?.allowedUserManagement);
    }
  } catch {
    /* ignore */
  }
  if (!isAllowed) return <Navigate to={DEFAULT_LANDING_ROUTE} replace />;
  return <>{children}</>;
}

function PortalRouteGuard({ portalKey, children }: { portalKey: string; children: ReactNode }) {
  let isAllowed = false;
  try {
    const raw = window.localStorage.getItem("user");
    if (raw) {
      const u = JSON.parse(raw);
      const assigned = Array.isArray(u?.assignedPortals) ? u.assignedPortals : [];
      const access = Array.isArray(u?.portalAccess) ? u.portalAccess : [];
      const norm = (s: string) =>
        String(s || "")
          .toLowerCase()
          .replace(/[\s_-]/g, "");
      const target = norm(portalKey);

      isAllowed =
        target === "reporting" ||
        assigned.some((p: string) => {
          const pNorm = norm(p);
          return (
            pNorm === target ||
            (target === "leave" && (pNorm.includes("leave") || pNorm.includes("attendance"))) ||
            (target === "scheduling" &&
              (pNorm.includes("schedul") || pNorm.includes("attendance"))) ||
            (target === "ticketing" && pNorm.includes("ticket")) ||
            (target === "surveillance" &&
              (pNorm.includes("surveil") || pNorm === "surveillance")) ||
            (target === "leasing" && pNorm.includes("leas")) ||
            (target === "housingleasing" && pNorm.includes("housingleas")) ||
            (target === "commission" && pNorm.includes("commiss")) ||
            (target === "ranker" && pNorm.includes("rank")) ||
            (target === "reporting" && pNorm.includes("report")) ||
            (target === "recon" && pNorm.includes("recon"))
          );
        }) ||
        access.some((p: any) => {
          const pNorm = norm(p?.portalName || "");
          return (
            pNorm === target ||
            (target === "leave" && (pNorm.includes("leave") || pNorm.includes("attendance"))) ||
            (target === "scheduling" &&
              (pNorm.includes("schedul") || pNorm.includes("attendance"))) ||
            (target === "ticketing" && pNorm.includes("ticket")) ||
            (target === "surveillance" &&
              (pNorm.includes("surveil") || pNorm === "surveillance")) ||
            (target === "leasing" && pNorm.includes("leas")) ||
            (target === "housingleasing" && pNorm.includes("housingleas")) ||
            (target === "commission" && pNorm.includes("commiss")) ||
            (target === "ranker" && pNorm.includes("rank")) ||
            (target === "reporting" && pNorm.includes("report")) ||
            (target === "recon" && pNorm.includes("recon"))
          );
        });
    }
  } catch {
    /* ignore */
  }

  if (!isAllowed) {
    // Avoid a redirect loop when a user does not have Team Chat portal access.
    const fallbackRoute =
      portalKey.toLowerCase() === "chat" ? NO_CHAT_ACCESS_FALLBACK_ROUTE : DEFAULT_LANDING_ROUTE;
    return <Navigate to={fallbackRoute} replace />;
  }
  return <>{children}</>;
}

/** Blocks direct navigation to a page whose "show_*" permission resolves to "hide". */
function PermissionRouteGuard({ permKey, children }: { permKey: string; children: ReactNode }) {
  const entry = getStoredPermissions().find((p) => p.permissionKey === permKey);
  const isAllowed = (entry?.accessLevel ?? "hide") !== "hide";
  if (!isAllowed) return <Navigate to={DEFAULT_LANDING_ROUTE} replace />;
  return <>{children}</>;
}

function OtpRouteGuard({ children }: { children: ReactNode }) {
  const { user, permissions } = useAuth();
  return hasOtpAccess(permissions, "manager", user) ? (
    <>{children}</>
  ) : (
    <Navigate to={DEFAULT_LANDING_ROUTE} replace />
  );
}

function RankerPortalGuard() {
  const auth = useRankerAuth();
  return (
    <>
      <Outlet />
      <RankerUserAccessModal isOpen={auth.isRankerUser} />
    </>
  );
}

function AddDevicesRouteGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!canAccessAddDevices(user?.email)) {
    return <Navigate to={DEFAULT_LANDING_ROUTE} replace />;
  }
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {/* ---------- Authentication ---------- */}
      <Route path="/" element={<Navigate to={DEFAULT_LANDING_ROUTE} replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup-2fa" element={<Setup2FAPage />} />
      <Route path="/verify-2fa" element={<Verify2FAPage />} />
      <Route path="/reset-2fa" element={<Reset2FAPage />} />

      {/* ---------- Public Pages (Accessible without login) ---------- */}
      <Route path="/privacy" element={<PublicPrivacyPage />} />
      <Route path="/contact-us" element={<PublicContactPage />} />
      <Route path="/contact" element={<Navigate to="/contact-us" replace />} />
      <Route path="/support" element={<Navigate to="/contact-us" replace />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        {/* ---------- Dashboard ---------- */}
        <Route path="/ai-chat" element={<AiChatPage />} />
        {/* Preserve old bookmarks while Chat Settings now lives in MIS Settings. */}
        <Route path="/chat/settings" element={<Navigate to="/settings" replace />} />
        <Route
          path="/chat/*"
          element={
            <PortalRouteGuard portalKey="chat">
              <ChatSystem />
            </PortalRouteGuard>
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
        <Route
          path="/otp/manager"
          element={
            <OtpRouteGuard>
              <OtpApprovalPage />
            </OtpRouteGuard>
          }
        />
        {/* ---------- Ticketing Portal ---------- */}
        <Route path="/ticketing/dashboard" element={<TicketingDashboardPage />} />
        <Route
          path="/ticketing/tickets"
          element={
            <PortalRouteGuard portalKey="ticketing">
              <TicketsPage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/ticketing/tickets/:id"
          element={
            <PortalRouteGuard portalKey="ticketing">
              <TicketDetailPage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/ticketing/categories"
          element={
            <PortalRouteGuard portalKey="ticketing">
              <SupportCategoriesPage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/ticketing/external"
          element={
            <PortalRouteGuard portalKey="ticketing">
              <ExternalPage />
            </PortalRouteGuard>
          }
        />

        {/* ---------- Sales Points Portal ---------- */}
        <Route
          path="/sales-points/dashboard"
          element={
            <PortalRouteGuard portalKey="commission">
              <CommissionAdminOnly>
                <CommissionDashboardPage />
              </CommissionAdminOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/my-sales-points"
          element={
            <PortalRouteGuard portalKey="commission">
              <CommissionPage key="legacy" />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/daily-sales-points"
          element={
            <PortalRouteGuard portalKey="commission">
              <CommissionAdminOnly>
                <CommissionPage key="daily" source="daily" />
              </CommissionAdminOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/structure"
          element={
            <PortalRouteGuard portalKey="commission">
              <CommissionAdminOnly>
                <DailyCommissionFilterPage />
              </CommissionAdminOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/privacy"
          element={
            <PortalRouteGuard portalKey="commission">
              <Privacy />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/support"
          element={
            <PortalRouteGuard portalKey="commission">
              <Support />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/sales-points/houses"
          element={
            <PortalRouteGuard portalKey="commission">
              <CommissionNonUserOnly>
                <HousesPage />
              </CommissionNonUserOnly>
            </PortalRouteGuard>
          }
        />
        <Route path="/sales-points/home" element={<Navigate to="/sales-points/houses" replace />} />
        {/* Legacy route redirects */}
        <Route path="/commission/dashboard" element={<Navigate to="/sales-points/dashboard" replace />} />
        <Route path="/commission/my-commission" element={<Navigate to="/sales-points/my-sales-points" replace />} />
        <Route path="/commission/daily-commission" element={<Navigate to="/sales-points/daily-sales-points" replace />} />
        <Route path="/commission/structure" element={<Navigate to="/sales-points/structure" replace />} />
        <Route path="/commission/privacy" element={<Navigate to="/sales-points/privacy" replace />} />
        <Route path="/commission/support" element={<Navigate to="/sales-points/support" replace />} />
        <Route path="/commission/houses" element={<Navigate to="/sales-points/houses" replace />} />
        <Route path="/commission/home" element={<Navigate to="/sales-points/houses" replace />} />
        {/* ---------- Ranker Portal ---------- */}
        <Route
          element={
            <PortalRouteGuard portalKey="ranker">
              <RankerPortalGuard />
            </PortalRouteGuard>
          }
        >
          <Route path="/ranker/dashboard" element={<RankerDashboardPage />} />
          <Route path="/ranker/standings" element={<StandingsPage />} />
          <Route path="/ranker/standings/detail" element={<StandingsDetailPage />} />
          <Route path="/ranker/star-ranker" element={<StarRankerPage />} />
          <Route path="/ranker/wall-of-fame" element={<WallOfFamePage />} />
          <Route path="/ranker/goals-vs-achievement" element={<GoalsVsAchievementPage />} />
          <Route path="/ranker/special-report" element={<SpecialReportPage />} />
          <Route path="/ranker/happening-board" element={<HappeningBoardPage />} />
          <Route path="/ranker/rules" element={<RulesPage />} />
          <Route path="/ranker/criteria-details" element={<CriteriaDetailsPage />} />
          <Route path="/ranker/upload" element={<RankerUploadPage />} />
        </Route>

        {/* ---------- Leasing Portal ---------- */}
        <Route
          path="/lease/dashboard"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_dashboard">
                <LeasingDashboardPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/dashboard"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_dashboard">
                <LeasingDashboardPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/leasing-view"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_view">
                <LeasingViewPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/manage-rent-payment-list"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_rentpayment_list">
                <ManageRentPaymentListPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/manage-rent-payment-agreement"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_rent_agreement">
                <ManageRentPaymentAgreementPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/rent-agreement-to-monthly-rent"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_rent_agreement_table">
                <RentAgreement2MonthlyRentPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/lease-monitor/next-month-rent-change"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_lease_monitor">
                <UpcomingRentChangesPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/lease-monitor/lease-expiry-breakdown"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_lease_monitor">
                <LeaseExpiryBreakdownPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/reports"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_reports">
                <LeasingReportsPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/bulk-upload/rent"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_bulk_upload">
                <BulkUploadRentPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/bulk-upload/accounting"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_bulk_upload">
                <BulkUploadAccountingPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/bulk-upload/lease-details"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_bulk_upload">
                <BulkUploadLeaseDetailsPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/manage-leasing"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_manage_leasing">
                <ManageLeasingPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/add-store"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_add_store">
                <AddStorePage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leasing/leasing-detail/:techId"
          element={
            <PortalRouteGuard portalKey="leasing">
              <PermissionRouteGuard permKey="leasing.show_leasing_detail">
                <LeasingDetailedPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />

        {/* ---------- Housing Leasing Portal ---------- */}
        <Route
          path="/housing-leasing/dashboard"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_dashboard">
                <HousingLeasingDashboardPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/manage-properties"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_manage_properties">
                <ManagePropertiesPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/manage-housing-leasing"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_manage_leasing">
                <ManageHousingLeasingPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/manage-rent-payment-list"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_rentpayment_list">
                <HousingManageRentPaymentListPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/manage-rent-payment-agreement"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_rent_agreement">
                <HousingManageRentPaymentAgreementPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/rent-agreement-to-monthly-rent"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_rent_agreement_table">
                <HousingRentAgreement2MonthlyRentPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/lease-monitor/next-month-rent-change"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_lease_monitor">
                <HousingUpcomingRentChangesPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/lease-monitor/lease-expiry-breakdown"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_lease_monitor">
                <HousingLeaseExpiryBreakdownPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/reports"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_reports">
                <HousingLeasingReportsPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/bulk-upload/rent"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_bulk_upload">
                <HousingBulkUploadRentPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/bulk-upload/accounting"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_bulk_upload">
                <HousingBulkUploadAccountingPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/bulk-upload/lease-details"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_bulk_upload">
                <HousingBulkUploadLeaseDetailsPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/detail/:unitId"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_leasing_detail">
                <HousingLeasingDetailedPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/occupants"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_occupants">
                <HousingOccupantsPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/utilities"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_utilities">
                <ManageUtilitiesPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/housing-leasing/bulk-upload/utilities"
          element={
            <PortalRouteGuard portalKey="housingLeasing">
              <PermissionRouteGuard permKey="housingleasing.show_utilities">
                <BulkUploadUtilitiesPage />
              </PermissionRouteGuard>
            </PortalRouteGuard>
          }
        />

        {/* ---------- Scheduling Portal ---------- */}
        <Route path="/scheduling" element={<Navigate to="/scheduling/my-schedule" replace />} />
        <Route path="/scheduling/dashboard" element={<Navigate to="/scheduling/my-schedule" replace />} />
        <Route
          path="/scheduling/my-schedule"
          element={
            <PortalRouteGuard portalKey="scheduling">
              <MySchedulePage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/scheduling/team"
          element={
            <PortalRouteGuard portalKey="scheduling">
              <TeamSchedulePage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/scheduling/upload"
          element={
            <PortalRouteGuard portalKey="scheduling">
              <UploadSchedulePage />
            </PortalRouteGuard>
          }
        />

        {/* ---------- Reporting Portal ---------- */}
        <Route
          path="/reporting"
          element={
            <PortalRouteGuard portalKey="reporting">
              <Navigate to="/reporting/pd-compensation" replace />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/reporting/pd-compensation"
          element={
            <PortalRouteGuard portalKey="reporting">
              <ReportingApp initialView="pd-compensation" />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/reporting/store-wise-pd-compensation"
          element={
            <PortalRouteGuard portalKey="reporting">
              <StoreWisePdCompensationPage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/reporting/retention-activation"
          element={
            <PortalRouteGuard portalKey="reporting">
              <RetentionActivationPage />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/reporting/profitability"
          element={
            <PortalRouteGuard portalKey="reporting">
              <ProfitabilityPage />
            </PortalRouteGuard>
          }
        />
        {/* ---------- Leave Portal ---------- */}
        <Route
          path="/leave"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveDashboardRedirect />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leave/dashboard"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveDashboardRedirect />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leave/request"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveRequestOnly>
                <RequestLeavePage />
              </LeaveRequestOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leave/my-leaves"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveRequestOnly>
                <RequestLeavePage />
              </LeaveRequestOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leave/approve"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveApproveOnly>
                <ApproveLeavePage />
              </LeaveApproveOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/leave/approvals"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveApproveOnly>
                <ApproveLeavePage />
              </LeaveApproveOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/attendance/dashboard"
          element={
            <PortalRouteGuard portalKey="leave">
              <LeaveDashboardRedirect />
            </PortalRouteGuard>
          }
        />

        {/* ---------- Surveillance Portal ---------- */}
        <Route
          path="/surveillance"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceRedirect />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/dashboard"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceDashboardOnly>
                <SurveillanceDashboardPage />
              </SurveillanceDashboardOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/requests"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceRequestsOnly>
                <ReportRequestsPage />
              </SurveillanceRequestsOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/requests/summary/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceRequestsOnly>
                <RequestedSurveillanceSummaryPage />
              </SurveillanceRequestsOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/requests/report/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceRequestsOnly>
                <RequestedSurveillanceReportPage />
              </SurveillanceRequestsOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/validate-and-assign"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceValidateOnly>
                <ValidateAndAssignPage />
              </SurveillanceValidateOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/validate-and-assign/agents"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceValidateOnly>
                <SurveillanceAgentsPage />
              </SurveillanceValidateOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/validate-and-assign/summary/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceValidateOnly>
                <RequestedSurveillanceSummaryPage />
              </SurveillanceValidateOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/validate-and-assign/review/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceValidateOnly>
                <SurveillanceReportReviewPage />
              </SurveillanceValidateOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/reports"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceReportsAccessOnly>
                <SurveillanceReportsPage />
              </SurveillanceReportsAccessOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/reports/submitted/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceReportsAccessOnly>
                <SubmittedSurveillanceReportPage />
              </SurveillanceReportsAccessOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/reports/:id"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceReportsAccessOnly>
                <SubmittedSurveillanceReportPage />
              </SurveillanceReportsAccessOnly>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/surveillance/no-access"
          element={
            <PortalRouteGuard portalKey="surveillance">
              <SurveillanceNoAccessPage />
            </PortalRouteGuard>
          }
        />

        {/* ---------- Shared with me (Surveillance) ----------
            Read-only view of Completed requests shared from Validate &
            Assign with Central Office people. Deliberately NOT behind
            PortalRouteGuard: recipients usually have no Surveillance portal.
            Still inside ProtectedRoute (logged-in only), and the API returns
            only what's shared with the caller, so there's nothing to leak. */}
        <Route
          path={SHARED_SURVEILLANCE_BASE}
          element={<ValidateAndAssignPage mode="shared" />}
        />
        <Route
          path={`${SHARED_SURVEILLANCE_BASE}/summary/:id`}
          element={<RequestedSurveillanceSummaryPage />}
        />
        <Route
          path={`${SHARED_SURVEILLANCE_BASE}/report/:id`}
          element={<SurveillanceReportReviewPage />}
        />

        {/* ---------- Recon Portal ---------- */}
        <Route
          path="/recon"
          element={
            <PortalRouteGuard portalKey="recon">
              <Navigate to="/recon/summary-report" replace />
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/dashboard"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={SALES_RECON_PAGE_IDS}><ReconDashboardPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/summary-report"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.SummaryReport]}><SummaryReportPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/sales-recon"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={SALES_RECON_PAGE_IDS}><SalesReconPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/loomis-report"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.LoomisReport]}><LoomisReportPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/sales-report"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.SalesReport]}><SalesReportPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/card-pointer"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.CardPointReport]}><CardPointerPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/vendor-reports"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.VendorData]}><ReconDataPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/manual-entries"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.ManualEntries]}><ReconManualEntryPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/uploader"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.Uploader]}><ReconUploaderPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/mapping"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard pages={[ReconPage.Mapping]}><ReconMappingPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />
        <Route
          path="/recon/access-management"
          element={
            <PortalRouteGuard portalKey="recon">
              <ReconPageGuard adminOnly><ReconAccessPage /></ReconPageGuard>
            </PortalRouteGuard>
          }
        />

        {/* ---------- User Manager ---------- */}
        <Route
          path="/admin/users"
          element={
            <UserManagementOnly>
              <UsersPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/users/:id"
          element={
            <UserManagementOnly>
              <UserDetailPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/permissions"
          element={
            <UserManagementOnly>
              <Navigate to="/admin/permissions/create" replace />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/permissions/create"
          element={
            <UserManagementOnly>
              <CreatePermissionPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/permissions/assign"
          element={
            <UserManagementOnly>
              <AssignPermissionsPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <UserManagementOnly>
              <DepartmentsPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/districts"
          element={
            <UserManagementOnly>
              <DistrictsPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/districts/:id"
          element={
            <UserManagementOnly>
              <DistrictDetailPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/states"
          element={
            <UserManagementOnly>
              <StatesPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/markets"
          element={
            <UserManagementOnly>
              <MarketsPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/markets/:id"
          element={
            <UserManagementOnly>
              <MarketDetailPage />
            </UserManagementOnly>
          }
        />
        <Route path="/admin/houses" element={<Navigate to="/sales-points/houses" replace />} />
        <Route
          path="/admin/stores"
          element={
            <UserManagementOnly>
              <StoresPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/stores/:id"
          element={
            <UserManagementOnly>
              <StoreDetailPage />
            </UserManagementOnly>
          }
        />
        <Route
          path="/admin/external"
          element={
            <UserManagementOnly>
              <ExternalPage />
            </UserManagementOnly>
          }
        />
        {/* MIS Information Routes */}
        <Route path="/mis/privacy" element={<MisPrivacyPage />} />
        <Route path="/mis/support" element={<MisSupportPage />} />
        <Route
          path="/mis/add-devices"
          element={
            <AddDevicesRouteGuard>
              <AddDevicesPage />
            </AddDevicesRouteGuard>
          }
        />
        <Route path="/add-devices" element={<Navigate to="/mis/add-devices" replace />} />
        {/* Custom 404 page — keeps sidebar + header visible */}
        <Route path="*" element={<NotFoundInApp />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
