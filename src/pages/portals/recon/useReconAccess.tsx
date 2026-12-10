import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Loader2, ShieldOff } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { reconAdminService, type ReconUserAccess } from "@/services/portals/recon";

export const ReconPage = { Uploader: 1, VendorData: 2, Mapping: 3, ManualEntries: 4, SummaryReport: 5, SalesReconCashReconciled: 6, SalesReport: 7, CardPointReport: 8, LoomisReport: 9, SalesReconCashVerified: 10, SalesReconCardReconciled: 11, SalesReconCardVerified: 12 } as const;
export const ReconAccess = { View: 1, Add: 2, Edit: 3, Delete: 4, Upload: 5 } as const;
export const SALES_RECON_PAGES = { Cash: { Reconciled: ReconPage.SalesReconCashReconciled, Verified: ReconPage.SalesReconCashVerified }, Card: { Reconciled: ReconPage.SalesReconCardReconciled, Verified: ReconPage.SalesReconCardVerified } } as const;
export const SALES_RECON_PAGE_IDS: number[] = [ReconPage.SalesReconCashReconciled, ReconPage.SalesReconCashVerified, ReconPage.SalesReconCardReconciled, ReconPage.SalesReconCardVerified];
export const RECON_PAGE_URLS: Record<string, number[]> = { "/recon/summary-report": [ReconPage.SummaryReport], "/recon/sales-recon": SALES_RECON_PAGE_IDS, "/recon/vendor-reports": [ReconPage.VendorData], "/recon/manual-entries": [ReconPage.ManualEntries], "/recon/uploader": [ReconPage.Uploader], "/recon/mapping": [ReconPage.Mapping] };

let cache: { userId: string; request: Promise<ReconUserAccess> } | null = null;

export function useReconAccess(page?: number) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const [userAccess, setUserAccess] = useState<ReconUserAccess | null>(null);

  useEffect(() => {
    if (!userId) return;
    if (cache?.userId !== userId) {
      const request = reconAdminService.getCurrentReconUserAccess().catch(() => {
        cache = null;
        return { isAdmin: false, access: [] };
      });
      cache = { userId, request };
    }
    let active = true;
    void cache.request.then((data) => active && setUserAccess(data));
    return () => {
      active = false;
    };
  }, [userId]);

  const isAdmin = !!userAccess?.isAdmin;
  const can = (pageTypeId: number, accessTypeId: number, fieldTypeId?: number) => isAdmin || !!userAccess?.access.some((x) => x.pageTypeId === pageTypeId && x.accessTypeId === accessTypeId && (x.fieldTypeId ?? null) === (fieldTypeId ?? null));
  const canViewAny = (pages: number[]) => pages.some((p) => can(p, ReconAccess.View));
  const has = (accessTypeId: number) => page !== undefined && can(page, accessTypeId);
  return { loaded: userAccess !== null, isAdmin, can, canViewAny, view: has(ReconAccess.View), add: has(ReconAccess.Add), edit: has(ReconAccess.Edit), remove: has(ReconAccess.Delete), upload: has(ReconAccess.Upload) };
}

export function ReconPageGuard({ pages, adminOnly, children }: { pages?: number[]; adminOnly?: boolean; children: ReactNode }) {
  const access = useReconAccess();
  if (!access.loaded) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (adminOnly ? !access.isAdmin : !access.canViewAny(pages ?? [])) {
    const firstUrl = Object.keys(RECON_PAGE_URLS).find((url) => access.canViewAny(RECON_PAGE_URLS[url]));
    if (pages?.includes(ReconPage.SummaryReport) && firstUrl) return <Navigate to={firstUrl} replace />;
    return (
      <div className="flex flex-col items-center gap-2 py-20 text-center text-muted-foreground">
        <ShieldOff className="h-8 w-8" />
        <p className="text-sm">You don't have access to this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}
