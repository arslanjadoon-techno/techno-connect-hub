import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Loader2, ShieldOff } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { reconAdminService, type ReconUserAccess } from "@/services/portals/recon";

export const ReconPage = { Uploader: 1, VendorData: 2, Mapping: 3, ManualEntries: 4, SummaryReport: 5, SalesReconCashReconciled: 6, SalesReport: 7, CardPointReport: 8, LoomisReport: 9, SalesReconCashVerified: 10, SalesReconCardReconciled: 11, SalesReconCardVerified: 12, Settings: 13 } as const;
export const ReconAccess = { View: 1, Add: 2, Edit: 3, Delete: 4, Upload: 5, DeleteAll: 6 } as const;
export const SALES_RECON_PAGES = { Cash: { Reconciled: ReconPage.SalesReconCashReconciled, Verified: ReconPage.SalesReconCashVerified }, Card: { Reconciled: ReconPage.SalesReconCardReconciled, Verified: ReconPage.SalesReconCardVerified } } as const;
export const SALES_RECON_PAGE_IDS: number[] = [ReconPage.SalesReconCashReconciled, ReconPage.SalesReconCashVerified, ReconPage.SalesReconCardReconciled, ReconPage.SalesReconCardVerified];
export const PAGE_ITEMS: Record<number, { title: string; label: string; actions: number[]; items: [string, string, number][] }> = {
  [ReconPage.Uploader]: { title: "Uploader Access", label: "File type", actions: [ReconAccess.View, ReconAccess.Upload], items: [["1", "Loomis", 2], ["2", "CardPoint", 16], ["3", "Sales Report", 21], ["4", "Superior", 5], ["5", "Brinks", 4], ["6", "TWG", 3], ["7", "Bank Statement", 22], ["8", "Clover", 18], ["9", "Pioneer", 17], ["10", "Batch Closing", 1]] },
  [ReconPage.VendorData]: { title: "Vendor Report Access", label: "Vendor", actions: [ReconAccess.View, ReconAccess.Edit, ReconAccess.Delete], items: [["loomis", "Loomis", 2], ["cardPoint", "CardPoint", 16], ["salesReport", "Sales Report", 21], ["superior", "Superior", 5], ["brinks", "Brinks", 4], ["twg", "TWG", 3], ["bank", "Bank Statement", 22], ["clover", "Clover", 18], ["pioneer", "Pioneer", 17], ["batchClosing", "Batch Closing", 1]] },
  [ReconPage.Mapping]: { title: "Mapping Access", label: "Mapping type", actions: [ReconAccess.View, ReconAccess.Add, ReconAccess.Edit, ReconAccess.Delete, ReconAccess.Upload, ReconAccess.DeleteAll], items: [["1", "Loomis", 2], ["2", "CardPoint", 16], ["3", "Superior", 5], ["4", "TWG", 3], ["5", "Brinks", 4], ["6", "Responsible", 23], ["7", "Bank", 22]] },
  [ReconPage.ManualEntries]: { title: "Manual Entries Access", label: "Entry type", actions: [ReconAccess.View, ReconAccess.Add, ReconAccess.Edit, ReconAccess.Delete, ReconAccess.Upload, ReconAccess.DeleteAll], items: [["1", "DSI Sales", 24], ["2", "Envelope", 6], ["3", "Expenses", 8], ["4", "Others", 25], ["5", "Emp Deductions", 26]] },
  [ReconPage.Settings]: { title: "Settings Access", label: "Setting", actions: [ReconAccess.Edit], items: [["1", "Small Balance Tolerance", 28]] },
};
export const RECON_PAGE_URLS: Record<string, number[]> = { "/recon/dashboard": SALES_RECON_PAGE_IDS, "/recon/summary-report": [ReconPage.SummaryReport], "/recon/sales-recon": SALES_RECON_PAGE_IDS, "/recon/vendor-reports": [ReconPage.VendorData], "/recon/manual-entries": [ReconPage.ManualEntries], "/recon/uploader": [ReconPage.Uploader], "/recon/mapping": [ReconPage.Mapping] };

let cache: { userId: string; request: Promise<ReconUserAccess> } | null = null;

export function useReconAccess(page?: number, itemKey?: string) {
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
  const rows = (pageTypeId: number, accessTypeId: number) => userAccess?.access.filter((x) => x.pageTypeId === pageTypeId && x.accessTypeId === accessTypeId) ?? [];
  const can = (pageTypeId: number, accessTypeId: number, fieldTypeId?: number) => {
    const found = rows(pageTypeId, accessTypeId);
    const fieldRows = found.filter((x) => x.fieldTypeId != null);
    return isAdmin || (fieldTypeId == null ? found.some((x) => x.fieldTypeId == null) : fieldRows.some((x) => x.fieldTypeId === fieldTypeId) || (fieldRows.length === 0 && found.length > 0));
  };
  const canItem = (pageTypeId: number, accessTypeId: number, itemKey: string) => can(pageTypeId, accessTypeId, PAGE_ITEMS[pageTypeId]?.items.find(([key]) => key === itemKey)?.[2] ?? 0);
  const canViewAny = (pages: number[]) => pages.some((p) => can(p, ReconAccess.View));
  const has = (accessTypeId: number) => page !== undefined && (itemKey ? canItem(page, accessTypeId, itemKey) : can(page, accessTypeId));
  return { loaded: userAccess !== null, isAdmin, can, canViewAny, canItem, view: has(ReconAccess.View), add: has(ReconAccess.Add), edit: has(ReconAccess.Edit), remove: has(ReconAccess.Delete), upload: has(ReconAccess.Upload), removeAll: has(ReconAccess.DeleteAll) };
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
