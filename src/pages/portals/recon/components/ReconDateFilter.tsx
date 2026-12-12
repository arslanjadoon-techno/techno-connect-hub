import { useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const toInput = (date?: Date) => (date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : "");

export function ReconDateFilter({ value, onSubmit, loading }: { value: DateRange | undefined; onSubmit: (range: DateRange) => void; loading?: boolean }) {
  const [from, setFrom] = useState(toInput(value?.from));
  const [to, setTo] = useState(toInput(value?.to));
  const valueFrom = toInput(value?.from);
  const valueTo = toInput(value?.to);

  useEffect(() => {
    setFrom(valueFrom);
    setTo(valueTo);
  }, [valueFrom, valueTo]);
  const invalid = !from || !to || from > to;

  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!invalid) onSubmit({ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) }); }}>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Start Date</Label>
        <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" />
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">End Date</Label>
        <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" />
      </div>
      <Button type="submit" size="sm" className="h-9" disabled={invalid || loading}>
        <Search className="mr-1.5 h-4 w-4" /> Search
      </Button>
    </form>
  );
}
