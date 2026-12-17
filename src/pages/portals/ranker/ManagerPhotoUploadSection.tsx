import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Trash2, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { rankerService } from "@/services/portals/ranker";
import { useRankerAuth } from "@/services/portals/ranker/ranker-auth";

interface ManagerOption {
  id: number;
  name: string;
  photoUrl: string | null;
}

export default function ManagerPhotoUploadSection() {
  const auth = useRankerAuth();
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [loadingManagers, setLoadingManagers] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState(false);

  const { isRankerAdmin } = auth;

  const loadManagers = async () => {
    setLoadingManagers(true);
    try {
      const result = await rankerService.getRankerManagers();
      setManagers(result);
    } catch (error: any) {
      toast.error(error?.message || "Could not load verified manager list");
    } finally {
      setLoadingManagers(false);
    }
  };

  useEffect(() => {
    loadManagers();
  }, []);

  const selectedManager = managers.find((manager) => String(manager.id) === selectedId);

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
    if (!selectedManager) return toast.error("Please select a verified manager");
    if (!file) return toast.error("Please select a profile photo");

    setLoading(true);
    try {
      const response = await rankerService.uploadRankerManagerPhoto(selectedManager.id, file);
      toast.success(response?.message || "Manager photo uploaded");
      setFile(null);
      setPreviewUrl(response?.data?.photoUrl || "");
      await loadManagers();
    } catch (error: any) {
      toast.error(error?.message || "Could not upload manager photo");
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!selectedManager) return toast.error("Please select a verified manager");
    setLoading(true);
    try {
      await rankerService.deleteRankerManagerPhoto(selectedManager.id);
      toast.success("Manager photo deleted");
      setFile(null);
      setPreviewUrl("");
      await loadManagers();
    } catch (error: any) {
      toast.error(error?.message || "Could not delete manager photo");
    } finally {
      setLoading(false);
    }
  };

  if (!isRankerAdmin) {
    return null;
  }

  return (
    <Card>
      <div className="space-y-1 px-6 pt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Star Ranker</p>
        <h2 className="font-display text-2xl font-bold text-foreground">Manager Photos</h2>
        <p className="text-sm text-muted-foreground">Select a verified market manager and upload or replace their Star Ranker profile photo.</p>
      </div>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Upload className="h-4 w-4 text-primary" />Verified Manager Photo Library
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[1fr_320px]">        <div className="space-y-4">
          <Select value={selectedId} onValueChange={setSelectedId} disabled={loadingManagers || managers.length === 0}>
            <SelectTrigger className="h-11">
              <SelectValue placeholder={loadingManagers ? "Loading verified managers..." : managers.length === 0 ? "No verified managers found" : "Select verified manager from database"} />
            </SelectTrigger>
            <SelectContent>
              {managers.map((manager) => (
                <SelectItem key={manager.id} value={String(manager.id)}>
                  {manager.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedManager && (
            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <div className="font-semibold">Verified Manager</div>
              <div className="mt-1 text-muted-foreground">
                ID: {selectedManager.id} • {selectedManager.name}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <label className="flex h-11 cursor-pointer items-center rounded-md border px-4 text-sm hover:bg-accent">
              <Upload className="mr-2 h-4 w-4" />Select Photo
              <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={(event) => selectFile(event.target.files?.[0])} />
            </label>
            <Button disabled={!selectedManager || !file || loading} onClick={upload}>
              <CheckCircle2 className="mr-2 h-4 w-4" />Upload / Replace
            </Button>
            <Button variant="destructive" disabled={!selectedManager || loading} onClick={remove}>
              <Trash2 className="mr-2 h-4 w-4" />Delete Photo
            </Button>
          </div>

          {!selectedManager && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <AlertCircle className="h-4 w-4" />Manager must be selected from the verified database list.
            </p>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border bg-muted/20">
          {(previewUrl || selectedManager?.photoUrl) ? (
            <img src={previewUrl || selectedManager?.photoUrl || ""} alt="Manager preview" className="aspect-square w-full object-cover" />
          ) : (
            <div className="flex aspect-square items-center justify-center text-sm text-muted-foreground">Profile photo preview</div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
