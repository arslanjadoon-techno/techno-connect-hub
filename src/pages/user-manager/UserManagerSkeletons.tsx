import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface UserManagerListSkeletonProps {
  /** Number of dropdown filters rendered in the toolbar */
  filterCount?: number;
  /** Number of data columns (excluding the trailing Actions column) */
  columnsCount?: number;
  /** Number of placeholder table rows to display */
  rowCount?: number;
  /** Show secondary header action button (e.g. Export to CSV) */
  showExportButton?: boolean;
  /** Show circular avatar placeholder in the first column */
  showAvatarColumn?: boolean;
  /** Show toggle switch placeholder in the last data column */
  showSwitchColumn?: boolean;
  /** Show view eye action icon placeholder alongside edit/delete */
  showViewAction?: boolean;
}

/**
 * Reusable skeleton loader for User Management CRUD list pages
 * (Users, Departments, States, Markets, Districts, Stores, External Team).
 */
export function UserManagerListSkeleton({
  filterCount = 0,
  columnsCount = 4,
  rowCount = 8,
  showExportButton = false,
  showAvatarColumn = false,
  showSwitchColumn = false,
  showViewAction = false,
}: UserManagerListSkeletonProps) {
  const totalColumns = columnsCount + 1;

  return (
    <div className="w-full space-y-5 animate-fade-in">
      {/* Page Header Skeleton */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          {showExportButton && <Skeleton className="h-9 w-36 rounded-md" />}
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>

      {/* Filters & Search Toolbar Skeleton */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        {filterCount > 0 ? (
          <div className="flex flex-wrap items-end gap-3">
            {Array.from({ length: filterCount }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-9 w-[180px] rounded-md" />
              </div>
            ))}
            <Skeleton className="h-9 w-28 rounded-md" />
          </div>
        ) : (
          <div />
        )}
        <Skeleton className="h-9 w-full sm:w-72 rounded-md" />
      </div>

      {/* Data Table Skeleton */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            {/* Table Header */}
            <div
              className="grid items-center gap-4 border-b bg-muted/60 px-4 h-12"
              style={{
                gridTemplateColumns: `repeat(${columnsCount}, minmax(0, 1fr)) 110px`,
              }}
            >
              {Array.from({ length: columnsCount }).map((_, colIdx) => (
                <Skeleton key={colIdx} className="h-4 w-24 max-w-full" />
              ))}
              <Skeleton className="h-4 w-16 ml-auto" />
            </div>

            {/* Table Body Rows */}
            <div className="divide-y divide-border/60">
              {Array.from({ length: rowCount }).map((_, rowIdx) => (
                <div
                  key={rowIdx}
                  className={`grid items-center gap-4 px-4 py-3 ${
                    rowIdx % 2 === 1 ? "bg-muted/20" : "bg-background"
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${columnsCount}, minmax(0, 1fr)) 110px`,
                  }}
                >
                  {Array.from({ length: columnsCount }).map((_, colIdx) => {
                    if (showAvatarColumn && colIdx === 0) {
                      return (
                        <div key={colIdx} className="flex items-center gap-2.5">
                          <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                          <Skeleton className="h-4 w-32 max-w-[70%]" />
                        </div>
                      );
                    }
                    if (showSwitchColumn && colIdx === columnsCount - 1) {
                      return (
                        <div key={colIdx} className="flex justify-end pr-2">
                          <Skeleton className="h-5 w-9 rounded-full" />
                        </div>
                      );
                    }
                    const widthClass =
                      colIdx === 0
                        ? "w-28"
                        : colIdx % 3 === 1
                          ? "w-24"
                          : colIdx % 3 === 2
                            ? "w-32"
                            : "w-20";
                    return <Skeleton key={colIdx} className={`h-4 ${widthClass} max-w-full`} />;
                  })}
                  <div className="flex items-center justify-end gap-1.5">
                    {showViewAction && <Skeleton className="h-8 w-8 rounded-md" />}
                    <Skeleton className="h-8 w-8 rounded-md" />
                    <Skeleton className="h-8 w-8 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pagination Footer Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-[78px] rounded-md" />
          <Skeleton className="h-8 w-8 rounded-md" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
      </div>
      <span className="sr-only" data-columns={totalColumns}>
        Loading records...
      </span>
    </div>
  );
}

/**
 * Skeleton loader for the User Detail Page (/admin/users/:id).
 */
export function UserDetailSkeleton() {
  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Skeleton className="h-9 w-36 rounded-md" />
        <div className="flex gap-2 flex-wrap">
          <Skeleton className="h-9 w-28 rounded-md" />
          <Skeleton className="h-9 w-28 rounded-md" />
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Profile Card */}
        <div className="lg:col-span-4 xl:col-span-3">
          <Card className="border border-border/80 shadow-xs">
            <CardContent className="p-6 flex flex-col items-center">
              <Skeleton className="w-24 h-24 rounded-2xl" />
              <Skeleton className="h-5 w-36 mt-3.5" />
              <Skeleton className="h-3.5 w-24 mt-1.5" />

              <div className="flex items-center justify-center gap-2 mt-3">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-5 w-44 rounded-full mt-2" />

              <div className="w-full border-t border-border/70 my-5" />

              <div className="w-full space-y-2.5">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border/60 bg-muted/20 p-2.5 flex items-center gap-3"
                  >
                    <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-2.5 w-16" />
                      <Skeleton className="h-3.5 w-28" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Stacked Detail Cards */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {/* Portal access card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 pt-4 px-5 flex flex-row items-center justify-between space-y-0">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-8" />
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 space-y-2.5">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-border/60 bg-muted/20 px-4 py-3 flex items-center justify-between"
                >
                  <div className="space-y-1.5">
                    <Skeleton className="h-2.5 w-14" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Coverage card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 pt-4 px-5 flex flex-row items-center justify-between space-y-0">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-36" />
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-1 space-y-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <Skeleton className="w-7 h-7 rounded-full shrink-0" />
                  <Skeleton className="h-3.5 w-14 shrink-0" />
                  <div className="flex flex-wrap gap-1.5 flex-1">
                    <Skeleton className="h-5 w-20 rounded-md" />
                    <Skeleton className="h-5 w-24 rounded-md" />
                  </div>
                  <Skeleton className="h-3.5 w-4" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Stores card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 pt-4 px-5 flex flex-row items-center justify-between space-y-0">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 flex flex-wrap gap-1.5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-6 w-28 rounded-md" />
              ))}
            </CardContent>
          </Card>

          {/* House card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 pt-4 px-5 flex flex-row items-center justify-between space-y-0">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-12" />
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0">
              <Skeleton className="h-6 w-32 rounded-md" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton loader for the inline UserForm editor while master portal options load.
 */
export function UserEditorSkeleton() {
  return (
    <div className="space-y-4 py-2 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
        ))}
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-36" />
        <div className="rounded-lg border border-border/60 p-3 space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-5 w-9 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-8 w-36 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton loader for the Portal Permissions list inside Create/Edit User modal.
 */
export function PortalPermissionsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/50 animate-fade-in">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-3 first:pt-1 last:pb-1"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-5 w-9 rounded-full shrink-0" />
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-2.5 w-48" />
            </div>
          </div>
          <Skeleton className="h-8 w-36 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Shared KPI row skeleton used by District, Market, and Store detail pages.
 */
function DetailKpiRowSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Card key={idx} className="border-border/60 shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-4 w-32 max-w-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/**
 * Shared manager/entity summary card skeleton used by District & Market detail pages.
 */
function ManagerCardSkeleton() {
  return (
    <Card className="border-border/60 shadow-xs">
      <CardHeader className="pb-3 border-b bg-muted/20">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </CardHeader>
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center gap-3.5 pb-4 border-b border-border/50">
          <Skeleton className="h-12 w-12 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
        <div className="rounded-lg bg-muted/30 p-3.5 space-y-2.5 border border-border/40">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Shared overview & associated stores skeleton for District & Market detail pages.
 */
function OverviewAndStoresSkeleton({ overviewCount = 8 }: { overviewCount?: number }) {
  return (
    <>
      <Card className="border-border/60 shadow-xs">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <Skeleton className="h-4 w-64 max-w-full" />
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: overviewCount }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 shadow-xs">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-7 w-28 rounded-md" />
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-lg border border-border/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-4 w-12 rounded-md" />
                </div>
                <Skeleton className="h-3 w-48 max-w-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  );
}

/**
 * Skeleton loader for District Detail Page (/admin/districts/:id).
 */
export function DistrictDetailSkeleton() {
  return (
    <div className="w-full space-y-6 pb-12 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-32 rounded-md" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
        </div>
      </div>

      <DetailKpiRowSkeleton />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <ManagerCardSkeleton />
        <ManagerCardSkeleton />
        <ManagerCardSkeleton />
      </div>

      <OverviewAndStoresSkeleton overviewCount={8} />
    </div>
  );
}

/**
 * Skeleton loader for Market Detail Page (/admin/markets/:id).
 */
export function MarketDetailSkeleton() {
  return (
    <div className="w-full space-y-6 pb-12 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-32 rounded-md" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
        </div>
      </div>

      <DetailKpiRowSkeleton />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ManagerCardSkeleton />
        <ManagerCardSkeleton />
      </div>

      <OverviewAndStoresSkeleton overviewCount={4} />
    </div>
  );
}

/**
 * Skeleton loader for Store Detail Page (/admin/stores/:id).
 */
export function StoreDetailSkeleton() {
  return (
    <div className="w-full space-y-6 pb-12 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-28 rounded-md" />
            <Skeleton className="h-3.5 w-20" />
          </div>
          <Skeleton className="h-7 w-56" />
        </div>
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>

      <DetailKpiRowSkeleton />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-border/60 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <Skeleton className="h-4 w-60 max-w-full" />
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-4 space-y-2">
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-4 w-72 max-w-full" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-border/40 bg-muted/20 p-3.5 space-y-2"
                  >
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </CardHeader>
            <CardContent className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-border/50 bg-muted/20 p-3 flex items-center gap-3"
                  >
                    <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column (1 col) */}
        <div className="space-y-6">
          <Card className="border-border/60 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <Skeleton className="h-4 w-40" />
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-border/40 bg-muted/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-16 rounded-md" />
                  </div>
                  <div className="pt-1.5 border-t border-border/30 space-y-1.5">
                    <Skeleton className="h-3.5 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border/60 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <Skeleton className="h-4 w-32" />
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Store Map View Skeleton */}
      <Card className="border-border/60 shadow-xs overflow-hidden">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-36 rounded-md" />
              <Skeleton className="h-8 w-32 rounded-md" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Skeleton className="w-full h-[360px] sm:h-[420px] rounded-none" />
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Skeleton loader for the permissions catalog list in CreatePermissionPage.
 */
export function PermissionCatalogSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/60 animate-fade-in">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="p-4 flex items-start justify-between gap-4">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-20 rounded-full" />
              <Skeleton className="h-4 w-32 rounded-md" />
            </div>
            <Skeleton className="h-3 w-3/4 max-w-md" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton loader for the granular user permissions list in AssignPermissionsPage.
 */
export function AssignPermissionsListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/60 animate-fade-in">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-20 rounded-full" />
            </div>
            <Skeleton className="h-3 w-2/3 max-w-sm" />
          </div>
          <Skeleton className="h-8 w-56 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton loader for dropdown user search results in AssignPermissionsPage.
 */
export function UserDropdownSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-1 p-1 animate-fade-in">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-3 rounded-md px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Skeleton className="h-7 w-7 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
          <Skeleton className="h-4 w-16 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton loader for dropdown permission options in AssignPermissionsPage.
 */
export function PermissionDropdownSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/50 animate-fade-in">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="px-3 py-2.5 space-y-1.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-4 w-16 rounded-full" />
          </div>
          <Skeleton className="h-2.5 w-48 max-w-full" />
        </div>
      ))}
    </div>
  );
}
