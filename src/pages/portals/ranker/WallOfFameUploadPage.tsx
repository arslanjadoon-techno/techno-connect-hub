import { useState } from "react";
import { Upload, Download, AlertCircle, CheckCircle2, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { rankerService } from "@/services/portals/ranker";
import { useRankerAuth } from "@/services/portals/ranker/ranker-auth";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function WallOfFameUploadPage() {
  const auth = useRankerAuth();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [title, setTitle] = useState("");
  const [championName, setChampionName] = useState("");
  const [market, setMarket] = useState("");
  const [loading, setLoading] = useState(false);

  if (!auth.isRankerAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <Card className="max-w-md border-red-200">
          <CardContent className="flex flex-col items-center p-8 text-center">
            <AlertCircle className="mb-3 h-10 w-10 text-red-500" />
            <h2 className="text-lg font-semibold">Admin Access Required</h2>
            <p className="mt-2 text-sm text-muted-foreground">Only Ranker administrators can upload Wall of Fame flyers.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectFile = (selected: File | undefined) => {
    if (!selected) return;
    const ext = selected.name.toLowerCase().split(".").pop();
    if (!ext || !["jpg", "jpeg", "png", "webp"].includes(ext)) {
      toast.error("Please select a JPG, PNG, or WEBP image");
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const upload = async () => {
    if (!file) return toast.error("Please select a flyer image");
    setLoading(true);
    try {
      await rankerService.uploadWallOfFame(file, {
        year: Number(year), month: Number(month), title, championName, market,
      });
      toast.success("Wall of Fame flyer uploaded successfully");
    } catch (error: any) {
      toast.error(error?.message || "Could not upload flyer");
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    setLoading(true);
    try {
      await rankerService.deleteWallOfFame(Number(year), Number(month));
      toast.success("Wall of Fame flyer deleted");
      setFile(null);
      setPreviewUrl("");
    } catch (error: any) {
      toast.error(error?.message || "Could not delete flyer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-6 p-4 md:p-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Upload Wall of Fame</h1>
        <p className="text-sm text-muted-foreground">Upload one completed flyer image for a selected month.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Monthly Flyer</CardTitle></CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={year} onValueChange={setYear}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{[2024,2025,2026,2027,2028].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>
              <Select value={month} onValueChange={setMonth}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{MONTHS.map((m,i) => <SelectItem key={m} value={String(i+1)}>{m}</SelectItem>)}</SelectContent></Select>
              <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Award title (optional)" />
              <Input value={championName} onChange={e => setChampionName(e.target.value)} placeholder="Champion name (optional)" />
              <Input value={market} onChange={e => setMarket(e.target.value)} placeholder="Market (optional)" />
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="flex h-11 cursor-pointer items-center rounded-md border px-4 text-sm hover:bg-accent">
                <Upload className="mr-2 h-4 w-4" />Select Flyer
                <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={e => selectFile(e.target.files?.[0])} />
              </label>
              <Button disabled={!file || loading} onClick={upload}><CheckCircle2 className="mr-2 h-4 w-4" />Upload / Replace</Button>
              <Button variant="destructive" disabled={loading} onClick={remove}><Trash2 className="mr-2 h-4 w-4" />Delete Month</Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border bg-muted/20">
            {previewUrl ? <img src={previewUrl} alt="Flyer preview" className="aspect-square w-full object-contain" /> : <div className="flex aspect-square items-center justify-center text-sm text-muted-foreground">Flyer preview</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
