import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Loader2, ShieldOff } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { reconAdminService, type ReconUserAccess } from "@/services/portals/recon";

export const ReconPage = { Uploader: 1, VendorData: 2, Mapping: 3, ManualEntries: 4, SummaryReport: 5, SalesRecon: 6, SalesReport: 7, CardPointReport: 8, LoomisReport: 9 } as const;
export const ReconAccess = { View: 1, Add: 2, Edit: 3, Delete: 4, Upload: 5, Export: 6 } as const;
export const RECON_PAGE_URLS: Record<string, number> = { "/recon/summary-report": ReconPage.SummaryReport, "/recon/sales-recon": ReconPage.SalesRecon, "/recon/vendor-reports": ReconPage.VendorData, "/recon/manual-entries": ReconPage.ManualEntries, "/recon/uploader": ReconPage.Uploader, "/recon/mapping": ReconPage.Mapping };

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

  const can = (pageTypeId: number, accessTypeId: number) => !!userAccess?.access.some((x) => x.pageTypeId === pageTypeId && x.accessTypeId === accessTypeId);
  const has = (accessTypeId: number) => page !== undefined && can(page, accessTypeId);
  return { loaded: userAccess !== null, isAdmin: !!userAccess?.isAdmin, can, view: has(ReconAccess.View), add: has(ReconAccess.Add), edit: has(ReconAccess.Edit), remove: has(ReconAccess.Delete), upload: has(ReconAccess.Upload), export: has(ReconAccess.Export) };
}

export function ReconPageGuard({ page, adminOnly, children }: { page?: number; adminOnly?: boolean; children: ReactNode }) {
  const access = useReconAccess(page);
  if (!access.loaded) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (adminOnly ? !access.isAdmin : !access.view) {
    const firstUrl = Object.keys(RECON_PAGE_URLS).find((url) => access.can(RECON_PAGE_URLS[url], ReconAccess.View));
    if (page === ReconPage.SummaryReport && firstUrl) return <Navigate to={firstUrl} replace />;
    return (
      <div className="flex flex-col items-center gap-2 py-20 text-center text-muted-foreground">
        <ShieldOff className="h-8 w-8" />
        <p className="text-sm">You don't have access to this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}
