import { useState, useEffect, useRef, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Search } from "lucide-react";
import { StatesApi, DistrictsApi, MarketsApi } from "@/lib/api/client";

// Shared between HousesPage.tsx (Commission portal's Houses admin) and
// ManagePropertiesPage.tsx (Housing Leasing) - both manage the same `/api/houses`
// registry, so the add/edit form and its State -> Market -> District cascade
// live here once instead of as two divergent copies.

export interface House {
  id: number;
  address: string;
  number: string;
  phone: string;
  // Legacy flat fields (kept for backward compatibility with create/update payloads)
  stateId: number;
  stateName?: string;
  districtId: number;
  districtName?: string;
  marketId: number;
  marketName?: string;
  // New nested objects returned by the backend (same as stores)
  state?: { id: number; name: string };
  district?: { id: number; name: string };
  market?: { id: number; name: string };
  createdAt?: string;
  updatedAt?: string;
}

export interface State {
  id: number;
  name: string;
  symbol: string;
}

export interface District {
  id: number;
  name: string;
  stateId: number;
}

export interface Market {
  id: number;
  name: string;
  stateId: number;
  districtId: number;
}

export interface HouseFormProps {
  initial: House | null;
  states: State[];
  isSaving: boolean;
  onSave: (data: {
    number: string;
    address: string;
    phone: string;
    stateId: number;
    districtId: number;
    marketId: number;
  }) => void;
}

export function HouseForm({ initial, states, isSaving, onSave }: HouseFormProps) {
  // The house code is the user's own identifier (no longer auto-generated).
  const [number, setNumber] = useState(initial?.number ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");

  const initStateId = initial?.state?.id ?? initial?.stateId;
  const initDistrictId = initial?.district?.id ?? initial?.districtId;
  const initMarketId = initial?.market?.id ?? initial?.marketId;
  const [stateId, setStateId] = useState<string>(initStateId ? initStateId.toString() : "");
  const [districtId, setDistrictId] = useState<string>(
    initDistrictId ? initDistrictId.toString() : "",
  );
  const [marketId, setMarketId] = useState<string>(initMarketId ? initMarketId.toString() : "");

  // Form dependent state spaces
  const [districts, setDistricts] = useState<District[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);

  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [marketsLoading, setMarketsLoading] = useState(false);

  const [stateSearch, setStateSearch] = useState("");
  const [districtSearch, setDistrictSearch] = useState("");
  const [marketSearch, setMarketSearch] = useState("");

  const stateSearchRef = useRef<HTMLInputElement>(null);
  const districtSearchRef = useRef<HTMLInputElement>(null);
  const marketSearchRef = useRef<HTMLInputElement>(null);

  // Form Level Cascading Trigger 1: State sets up Valid Market Listings
  // (districts.market_id is the real FK - a district belongs to one market,
  // not the other way around - so Market must come before District here).
  useEffect(() => {
    if (!stateId) {
      setMarkets([]);
      setDistricts([]);
      return;
    }

    const loadStateSpecificMarkets = async () => {
      try {
        setMarketsLoading(true);
        const apiClient = MarketsApi.getAll as any;
        const res = await apiClient({ state: stateId });
        if (res.success) {
          setMarkets(res.data);
          if (initial && String(initial.state?.id ?? initial.stateId) === stateId) {
            setMarketId(String(initial.market?.id ?? initial.marketId ?? ""));
          } else {
            setMarketId("");
            setDistrictId("");
            setDistricts([]);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setMarketsLoading(false);
      }
    };

    loadStateSpecificMarkets();
  }, [stateId, initial]);

  // Form Level Cascading Trigger 2: Market sets up Valid District Listings
  useEffect(() => {
    if (!marketId) {
      setDistricts([]);
      return;
    }

    const loadMarketSpecificDistricts = async () => {
      try {
        setDistrictsLoading(true);
        const apiClient = DistrictsApi.getAll as any;
        const res = await apiClient({ market: marketId });
        if (res.success) {
          setDistricts(res.data);
          if (initial && String(initial.market?.id ?? initial.marketId) === marketId) {
            setDistrictId(String(initial.district?.id ?? initial.districtId ?? ""));
          } else {
            setDistrictId("");
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setDistrictsLoading(false);
      }
    };

    loadMarketSpecificDistricts();
  }, [marketId, initial]);

  const filteredStates = useMemo(() => {
    return states.filter((s) => s.name.toLowerCase().includes(stateSearch.toLowerCase()));
  }, [states, stateSearch]);

  const filteredMarkets = useMemo(() => {
    return markets.filter((m) => m.name.toLowerCase().includes(marketSearch.toLowerCase()));
  }, [markets, marketSearch]);

  const filteredDistricts = useMemo(() => {
    return districts.filter((d) => d.name.toLowerCase().includes(districtSearch.toLowerCase()));
  }, [districts, districtSearch]);

  return (
    <div className="space-y-4">
      {/* Row 1: Code & Address */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Code</Label>
          <Input
            value={number}
            disabled={isSaving}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="e.g. HOU-TX-014"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Address</Label>
          <Input
            value={address}
            disabled={isSaving}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Complete street address details"
          />
        </div>
      </div>

      {/* Row 2: Email & Phone */}
      <div className="grid grid-cols-1 gap-3">
        <div className="space-y-1.5">
          <Label>Phone Number</Label>
          <Input
            value={phone}
            disabled={isSaving}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 23 456 865"
          />
        </div>
      </div>

      {/* Cascading Drops Hierarchy Matrix */}
      <div className="grid grid-cols-3 gap-3">
        {/* Drop 1: State Selection */}
        <div className="space-y-1.5">
          <Label>State</Label>
          <Select
            value={stateId}
            disabled={isSaving || !!initial}
            onValueChange={setStateId}
            onOpenChange={(open) => {
              if (!open) setStateSearch("");
              else setTimeout(() => stateSearchRef.current?.focus(), 100);
            }}
          >
            <SelectTrigger className="w-full bg-white dark:bg-zinc-950">
              <SelectValue placeholder="Select state" />
            </SelectTrigger>
            <SelectContent
              onKeyDown={(e) => e.stopPropagation()}
              onKeyUp={(e) => e.stopPropagation()}
            >
              <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                <input
                  ref={stateSearchRef}
                  placeholder="Search states..."
                  value={stateSearch}
                  onChange={(e) => {
                    setStateSearch(e.target.value);
                    setTimeout(() => stateSearchRef.current?.focus(), 0);
                  }}
                  className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                />
              </div>
              {filteredStates.map((s) => (
                <SelectItem key={s.id} value={s.id.toString()}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Drop 2: Dependent Market Selection */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label>Market</Label>
            {marketsLoading && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
          </div>
          <Select
            value={marketId}
            disabled={isSaving || !stateId || marketsLoading || !!initial}
            onValueChange={setMarketId}
            onOpenChange={(open) => {
              if (!open) setMarketSearch("");
              else setTimeout(() => marketSearchRef.current?.focus(), 100);
            }}
          >
            <SelectTrigger className="w-full bg-white dark:bg-zinc-950">
              <SelectValue placeholder={!stateId ? "Choose state" : "Select market"} />
            </SelectTrigger>
            <SelectContent
              onKeyDown={(e) => e.stopPropagation()}
              onKeyUp={(e) => e.stopPropagation()}
            >
              <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                <input
                  ref={marketSearchRef}
                  placeholder="Search markets..."
                  value={marketSearch}
                  onChange={(e) => {
                    setMarketSearch(e.target.value);
                    setTimeout(() => marketSearchRef.current?.focus(), 0);
                  }}
                  className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                />
              </div>
              {filteredMarkets.length === 0 ? (
                <p className="text-[11px] text-center text-muted-foreground p-2">
                  {marketsLoading ? "Fetching records..." : "No markets found"}
                </p>
              ) : (
                filteredMarkets.map((m) => (
                  <SelectItem key={m.id} value={m.id.toString()}>
                    {m.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Drop 3: Dependent District Selection */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label>District</Label>
            {districtsLoading && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
          </div>
          <Select
            value={districtId}
            disabled={isSaving || !marketId || districtsLoading || !!initial}
            onValueChange={setDistrictId}
            onOpenChange={(open) => {
              if (!open) setDistrictSearch("");
              else setTimeout(() => districtSearchRef.current?.focus(), 100);
            }}
          >
            <SelectTrigger className="w-full bg-white dark:bg-zinc-950">
              <SelectValue placeholder={!marketId ? "Choose market" : "Select district"} />
            </SelectTrigger>
            <SelectContent
              onKeyDown={(e) => e.stopPropagation()}
              onKeyUp={(e) => e.stopPropagation()}
            >
              <div className="flex items-center px-2 py-1.5 border-b sticky top-0 bg-popover z-10">
                <Search className="h-3.5 w-3.5 mr-2 text-muted-foreground shrink-0" />
                <input
                  ref={districtSearchRef}
                  placeholder="Search districts..."
                  value={districtSearch}
                  onChange={(e) => {
                    setDistrictSearch(e.target.value);
                    setTimeout(() => districtSearchRef.current?.focus(), 0);
                  }}
                  className="w-full text-xs bg-transparent outline-none placeholder:text-muted-foreground"
                />
              </div>
              {filteredDistricts.length === 0 ? (
                <p className="text-[11px] text-center text-muted-foreground p-2">
                  {districtsLoading ? "Fetching records..." : "No districts found"}
                </p>
              ) : (
                filteredDistricts.map((d) => (
                  <SelectItem key={d.id} value={d.id.toString()}>
                    {d.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Button
        className="w-full flex items-center justify-center gap-2"
        disabled={
          !number.trim() ||
          !address.trim() ||
          !phone.trim() ||
          !stateId ||
          !districtId ||
          !marketId ||
          isSaving ||
          districtsLoading ||
          marketsLoading
        }
        onClick={() =>
          onSave({
            number: number.trim(),
            address: address.trim(),
            phone: phone.trim(),
            stateId: Number(stateId),
            districtId: Number(districtId),
            marketId: Number(marketId),
          })
        }
      >
        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
        {initial ? "Update House" : "Save House"}
      </Button>
    </div>
  );
}
