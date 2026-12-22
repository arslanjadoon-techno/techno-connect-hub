import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { AdminGuard, CrudPage } from "@/components/crud-page";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Search, XCircle } from "lucide-react";
import { StatesApi, DistrictsApi, MarketsApi } from "@/lib/api/client";
import { housesService } from "@/services/portals/commission";
import { HouseForm, type House, type State, type District, type Market } from "./house-form";

export default function HousesPage() {
  // Lets a caller (e.g. Housing Leasing's "Add Property" button) deep-link
  // straight into the Add dialog with `?add=1`, instead of landing on the
  // plain list and needing an extra click to open it.
  const [searchParams, setSearchParams] = useSearchParams();
  const autoOpenAdd = searchParams.get("add") === "1";

  const [houses, setHouses] = useState<House[]>([]);
  const [states, setStates] = useState<State[]>([]);

  // Cascading lists for toolbar selection
  const [districtsForFilter, setDistrictsForFilter] = useState<District[]>([]);
  const [marketsForFilter, setMarketsForFilter] = useState<Market[]>([]);

  // Toolbar state selection tracking
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>("all");
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState<string>("all");
  const [selectedMarketFilter, setSelectedMarketFilter] = useState<string>("all");

  // Search state query buffers
  const [mainStateSearch, setMainStateSearch] = useState("");
  const [mainDistrictSearch, setMainDistrictSearch] = useState("");
  const [mainMarketSearch, setMainMarketSearch] = useState("");

  const mainStateSearchRef = useRef<HTMLInputElement>(null);
  const mainDistrictSearchRef = useRef<HTMLInputElement>(null);
  const mainMarketSearchRef = useRef<HTMLInputElement>(null);

  // Loaders flags
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [filterDistrictsLoading, setFilterDistrictsLoading] = useState(false);
  const [filterMarketsLoading, setFilterMarketsLoading] = useState(false);

  // Pagination states
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(15);
  const [totalRecords, setTotalRecords] = useState<number>(0);

  // Synchronous atomic state blockers
  const lastFetchedKey = useRef<string>("");
  const isFetchingRef = useRef<boolean>(false);
  const initialLookupsFetchedRef = useRef<boolean>(false);

  // Dynamic paginated master fetch handler
  const fetchHouses = async (
    targetPage: number,
    targetSize: number,
    targetState: string,
    targetDistrict: string,
    targetMarket: string,
  ) => {
    const currentRequestKey = `${targetPage}-${targetSize}-${targetState}-${targetDistrict}-${targetMarket}`;

    if (lastFetchedKey.current === currentRequestKey || isFetchingRef.current) {
      return;
    }

    try {
      setLoading(true);
      isFetchingRef.current = true;
      lastFetchedKey.current = currentRequestKey;

      // Core Lookup: Sirf states fetch hoga runtime initialization lifecycle pr
      if (!initialLookupsFetchedRef.current) {
        const statesRes = await StatesApi.getAll();
        if (statesRes.success) {
          setStates(statesRes.data);
          initialLookupsFetchedRef.current = true;
        }
      }

      const res = await housesService.getAll({
        page: targetPage,
        size: targetSize,
        state: targetState !== "all" ? targetState : undefined,
        district: targetDistrict !== "all" ? targetDistrict : undefined,
        market: targetMarket !== "all" ? targetMarket : undefined,
      });

      if (res.success) {
        // Mathematical validation fallback guard if items in targeted current page turn empty
        if (
          res.data.length === 0 &&
          res.pagination &&
          res.pagination.totalRecords > 0 &&
          targetPage > 0
        ) {
          const maxAvailablePage = Math.ceil(res.pagination.totalRecords / targetSize) - 1;
          const fallbackPage = Math.max(0, maxAvailablePage);

          isFetchingRef.current = false;
          lastFetchedKey.current = "";
          setPage(fallbackPage);
          return;
        }

        setHouses(res.data);
        setTotalRecords(res.pagination?.totalRecords ?? res.data.length);
      } else {
        toast.error(res.message || "Failed to load houses");
        lastFetchedKey.current = "";
      }
    } catch (err: any) {
      toast.error(err?.message || "Something went wrong while fetching data");
      lastFetchedKey.current = "";
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  };

  // Master fetch effect watcher
  useEffect(() => {
    fetchHouses(page, size, selectedStateFilter, selectedDistrictFilter, selectedMarketFilter);
  }, [page, size, selectedStateFilter, selectedDistrictFilter, selectedMarketFilter]);

  // CASCADING HIERARCHY LAYER 1: State change handling triggers market load
  // (districts.market_id is the real FK - a district belongs to one market -
  // so Market must come before District here, same as the Add/Edit form).
  useEffect(() => {
    if (!selectedStateFilter || selectedStateFilter === "all") {
      setMarketsForFilter([]);
      setDistrictsForFilter([]);
      return;
    }

    const loadMarketsForToolbarFilter = async () => {
      try {
        setFilterMarketsLoading(true);
        const apiClient = MarketsApi.getAll as any;
        const res = await apiClient({ state: selectedStateFilter });
        if (res.success) {
          setMarketsForFilter(res.data);
        }
      } catch (err) {
        console.error("Failed to load cascading market options", err);
      } finally {
        setFilterMarketsLoading(false);
      }
    };

    loadMarketsForToolbarFilter();
  }, [selectedStateFilter]);

  // CASCADING HIERARCHY LAYER 2: Market change handling triggers district load
  useEffect(() => {
    if (!selectedMarketFilter || selectedMarketFilter === "all") {
      setDistrictsForFilter([]);
      return;
    }

    const loadDistrictsForToolbarFilter = async () => {
      try {
        setFilterDistrictsLoading(true);
        const apiClient = DistrictsApi.getAll as any;
        const res = await apiClient({ market: selectedMarketFilter });
        if (res.success) {
          setDistrictsForFilter(res.data);
        }
      } catch (err) {
        console.error("Failed to load cascading district options", err);
      } finally {
        setFilterDistrictsLoading(false);
      }
    };

    loadDistrictsForToolbarFilter();
  }, [selectedMarketFilter]);

  const handleStateFilterChange = (newState: string) => {
    lastFetchedKey.current = "";
    setPage(0);
    setSelectedMarketFilter("all");
    setSelectedDistrictFilter("all");
    setMarketsForFilter([]);
    setDistrictsForFilter([]);
    setSelectedStateFilter(newState);
  };

  const handleMarketFilterChange = (newMarket: string) => {
    lastFetchedKey.current = "";
    setPage(0);
    setSelectedDistrictFilter("all");
    setDistrictsForFilter([]);
    setSelectedMarketFilter(newMarket);
  };

  const handleDistrictFilterChange = (newDistrict: string) => {
    lastFetchedKey.current = "";
    setPage(0);
    setSelectedDistrictFilter(newDistrict);
  };

  const handleResetFilters = () => {
    if (
      selectedStateFilter === "all" &&
      selectedDistrictFilter === "all" &&
      selectedMarketFilter === "all"
    )
      return;
    lastFetchedKey.current = "";
    setPage(0);
    setSelectedStateFilter("all");
    setSelectedDistrictFilter("all");
    setSelectedMarketFilter("all");
    setDistrictsForFilter([]);
    setMarketsForFilter([]);
    toast.success("Filters cleared successfully");
  };

  const handleDelete = async (s: House) => {
    try {
      setActionLoading(true);
      const res = await housesService.delete(s.id);
      if (res.success) {
        toast.success(res.message || "House deleted successfully");
        lastFetchedKey.current = "";
        fetchHouses(page, size, selectedStateFilter, selectedDistrictFilter, selectedMarketFilter);
      } else {
        toast.error(res.message || "Could not delete house");
      }
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSave = async (
    initial: House | null,
    formData: {
      number: string;
      address: string;
      phone: string;
      stateId: number;
      districtId: number;
      marketId: number;
    },
    close: () => void,
  ) => {
    try {
      setActionLoading(true);
      if (initial) {
        const res = await housesService.update({
          id: initial.id,
          number: formData.number,
            name: formData.address,
          address: formData.address,
          email: "",
          phone: formData.phone,
          stateId: formData.stateId,
          districtId: formData.districtId,
          marketId: formData.marketId,
        });
        if (res.success) {
          toast.success(res.message || "House updated successfully");
          lastFetchedKey.current = "";
          fetchHouses(
            page,
            size,
            selectedStateFilter,
            selectedDistrictFilter,
            selectedMarketFilter,
          );
          close();
        } else {
          toast.error(res.message || "Update failed");
        }
      } else {
        const res = await housesService.add({
          number: formData.number,
            name: formData.address,
          address: formData.address,
          email: "",
          phone: formData.phone,
          stateId: formData.stateId,
          districtId: formData.districtId,
          marketId: formData.marketId,
        });
        if (res.success) {
          toast.success(res.message || "House added successfully");
          lastFetchedKey.current = "";
          fetchHouses(
            page,
            size,
            selectedStateFilter,
            selectedDistrictFilter,
            selectedMarketFilter,
          );
          close();
        } else {
          toast.error(res.message || "Failed to create house");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Operation failed");
    } finally {
      setActionLoading(false);
    }
  };

  // Inline dropdown query filter matching optimization hooks
  const filteredMainStatesOptions = useMemo(() => {
    return states.filter((s) => s.name.toLowerCase().includes(mainStateSearch.toLowerCase()));
  }, [states, mainStateSearch]);

  const filteredMainDistrictsOptions = useMemo(() => {
    return districtsForFilter.filter((d) =>
      d.name.toLowerCase().includes(mainDistrictSearch.toLowerCase()),
    );
  }, [districtsForFilter, mainDistrictSearch]);

  const filteredMainMarketsOptions = useMemo(() => {
    return marketsForFilter.filter((m) =>
      m.name.toLowerCase().includes(mainMarketSearch.toLowerCase()),
    );
  }, [marketsForFilter, mainMarketSearch]);

  if (loading && houses.length === 0) {
    return (
      <div className="flex h-[50vh] w-full flex-col items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm font-medium">Loading Houses Management Portal...</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="w-full border-0 shadow-none bg-transparent [&_input]:bg-white dark:[&_input]:bg-zinc-950 [&_button.w-\[180px\]]:bg-white dark:[&_button.w-\[180px\]]:bg-zinc-950 [&_thead]:bg-zinc-200 dark:[&_thead]:bg-zinc-800 [&_thead]:border-b-2 [&_thead]:border-border [&_th]:font-bold [&_th]:text-zinc-900 dark:[&_th]:text-zinc-100 [&_th]:h-12 [&_tbody_tr]:bg-background [&_tbody_tr]:even:bg-zinc-50/50 dark:[&_tbody_tr]:even:bg-zinc-900/30 [&_tbody_tr]:hover:bg-muted/40 [&_th:last-child]:text-right [&_th:last-child]:pr-10 [&_td:last-child]:text-right [&_td[colspan]]:text-center [&_td[colspan]]:font-medium">
        <div className="[&_.flex-col]:flex-row [&_.flex-col]:items-center [&_.flex-col]:justify-between [&_.max-w-sm]:order-last [&_.max-w-sm]:ml-auto">
          <CrudPage<House>
            title="Houses"
            subtitle="Manage rental houses"
            rows={houses}
            rowKey={(s) => s.id.toString()}
            isSaving={actionLoading}
            isLoading={loading}
            rowCount={totalRecords}
            page={page}
            pageSize={size}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => setSize(newSize)}
            autoOpenAdd={autoOpenAdd}
            onAutoOpenHandled={() => {
              searchParams.delete("add");
              setSearchParams(searchParams, { replace: true });
            }}

            extraToolbar={
              <div className="flex items-end gap-3 pb-0.5">
                {/* 1. STATE TOOLBAR FILTER */}
                <div className="relative flex flex-col pt-2.5">
                  <span className="absolute -top-1 left-2 bg-background px-1 text-[11px] font-semibold text-muted-foreground z-10">
                    State
                  </span>
                  <Select
                    value={selectedStateFilter}
                    onValueChange={handleStateFilterChange}
                    onOpenChange={(open) => {
                      if (!open) setMainStateSearch("");
                      else setTimeout(() => mainStateSearchRef.current?.focus(), 100);
                    }}
                  >
                    <SelectTrigger className="w-[180px] h-9 focus:ring-0 border-muted-foreground/40">
                      <SelectValue placeholder="Filter by State" />
                    </SelectTrigger>
                    <SelectContent
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                        <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                        <input
                          ref={mainStateSearchRef}
                          placeholder="Search states..."
                          value={mainStateSearch}
                          onChange={(e) => {
                            setMainStateSearch(e.target.value);
                            setTimeout(() => mainStateSearchRef.current?.focus(), 0);
                          }}
                          className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                      <SelectItem value="all">All States</SelectItem>
                      {filteredMainStatesOptions.map((s) => (
                        <SelectItem key={s.id} value={s.id.toString()}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 2. CASCADING DEPENDENT MARKET TOOLBAR FILTER */}
                <div className="relative flex flex-col pt-2.5">
                  <span className="absolute -top-1 left-2 bg-background px-1 text-[11px] font-semibold text-muted-foreground z-10">
                    Market
                  </span>
                  <Select
                    value={selectedMarketFilter}
                    disabled={selectedStateFilter === "all" || filterMarketsLoading}
                    onValueChange={handleMarketFilterChange}
                    onOpenChange={(open) => {
                      if (!open) setMainMarketSearch("");
                      else setTimeout(() => mainMarketSearchRef.current?.focus(), 100);
                    }}
                  >
                    <SelectTrigger className="w-[180px] h-9 focus:ring-0 border-muted-foreground/40 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:opacity-60 disabled:cursor-not-allowed">
                      {filterMarketsLoading ? (
                        <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                          <Loader2 className="h-3 w-3 animate-spin" /> Loading...
                        </div>
                      ) : (
                        <SelectValue placeholder="All Markets" />
                      )}
                    </SelectTrigger>
                    <SelectContent
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                        <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                        <input
                          ref={mainMarketSearchRef}
                          placeholder="Search markets..."
                          value={mainMarketSearch}
                          onChange={(e) => {
                            setMainMarketSearch(e.target.value);
                            setTimeout(() => mainMarketSearchRef.current?.focus(), 0);
                          }}
                          className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                      <SelectItem value="all">All Markets</SelectItem>
                      {filteredMainMarketsOptions.map((m) => (
                        <SelectItem key={m.id} value={m.id.toString()}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 3. CASCADING DEPENDENT DISTRICT TOOLBAR FILTER */}
                <div className="relative flex flex-col pt-2.5">
                  <span className="absolute -top-1 left-2 bg-background px-1 text-[11px] font-semibold text-muted-foreground z-10">
                    District
                  </span>
                  <Select
                    value={selectedDistrictFilter}
                    disabled={selectedMarketFilter === "all" || filterDistrictsLoading}
                    onValueChange={handleDistrictFilterChange}
                    onOpenChange={(open) => {
                      if (!open) setMainDistrictSearch("");
                      else setTimeout(() => mainDistrictSearchRef.current?.focus(), 100);
                    }}
                  >
                    <SelectTrigger className="w-[180px] h-9 focus:ring-0 border-muted-foreground/40 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 disabled:opacity-60 disabled:cursor-not-allowed">
                      {filterDistrictsLoading ? (
                        <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                          <Loader2 className="h-3 w-3 animate-spin" /> Loading...
                        </div>
                      ) : (
                        <SelectValue placeholder="All Districts" />
                      )}
                    </SelectTrigger>
                    <SelectContent
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                        <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                        <input
                          ref={mainDistrictSearchRef}
                          placeholder="Search districts..."
                          value={mainDistrictSearch}
                          onChange={(e) => {
                            setMainDistrictSearch(e.target.value);
                            setTimeout(() => mainDistrictSearchRef.current?.focus(), 0);
                          }}
                          className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                      <SelectItem value="all">All Districts</SelectItem>
                      {filteredMainDistrictsOptions.map((d) => (
                        <SelectItem key={d.id} value={d.id.toString()}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 4. RESET ACTION TRIGGER BUTTON */}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={
                    selectedStateFilter === "all" &&
                    selectedDistrictFilter === "all" &&
                    selectedMarketFilter === "all"
                  }
                  onClick={handleResetFilters}
                  className="h-9 px-3 text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 border border-dashed border-muted-foreground/30 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted-foreground transition-all duration-300 ease-out group active:scale-95"
                >
                  <XCircle className="h-3.5 w-3.5 mr-1.5 text-muted-foreground/70 group-hover:text-destructive group-hover:rotate-90 transition-transform duration-300 ease-in-out" />
                  Reset Filters
                </Button>
              </div>
            }

            columns={[
              {
                key: "number",
                header: "Code",
                accessor: (s) => (
                  <div className="py-2 text-left font-mono font-medium text-xs">{s.number}</div>
                ),
                searchValue: (s) => s.number,
              },
              {
                key: "address",
                header: "Address",
                accessor: (s) => (
                  <div
                    className="py-2 text-left text-xs text-muted-foreground max-w-[200px] truncate"
                    title={s.address}
                  >
                    {s.address}
                  </div>
                ),
                searchValue: (s) => s.address,
              },
              {
                key: "phone",
                header: "Phone",
                accessor: (s) => (
                  <div className="py-2 text-left text-xs text-zinc-600 dark:text-zinc-400">
                    {s.phone}
                  </div>
                ),
                searchValue: (s) => s.phone,
              },
              {
                key: "state",
                header: "State",
                accessor: (s) => (
                  <div className="py-2 text-left text-muted-foreground">
                    {s.state?.name ?? s.stateName ?? "â€”"}
                  </div>
                ),
                searchValue: (s) => s.state?.name ?? s.stateName ?? "",
              },
              {
                key: "district",
                header: "District",
                accessor: (s) => (
                  <div className="py-2 text-left text-zinc-700 dark:text-zinc-300 font-medium">
                    {s.district?.name ?? s.districtName ?? "â€”"}
                  </div>
                ),
                searchValue: (s) => s.district?.name ?? s.districtName ?? "",
              },
              {
                key: "market",
                header: "Market",
                accessor: (s) => (
                  <div className="py-2 text-left text-zinc-700 dark:text-zinc-300 font-medium">
                    {s.market?.name ?? s.marketName ?? "â€”"}
                  </div>
                ),
                searchValue: (s) => s.market?.name ?? s.marketName ?? "",
              },
            ]}
            onDelete={handleDelete}
            renderForm={(initial, close) => (
              <HouseForm
                initial={initial}
                states={states}
                isSaving={actionLoading}
                onSave={(formData) => handleSave(initial, formData, close)}
              />
            )}
          />
        </div>
      </div>
    </div>
  );
}
