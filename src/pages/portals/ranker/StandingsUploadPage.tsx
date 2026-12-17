import { useState } from "react";
import { Download, Upload, FileSpreadsheet, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { rankerService } from "@/services/portals/ranker";
import { useRankerAuth } from "@/services/portals/ranker/ranker-auth";

export default function StandingsUploadPage() {
  const auth = useRankerAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  if (!auth.isRankerAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <Card className="max-w-md border-red-200">
          <CardContent className="flex flex-col items-center p-8 text-center">
            <AlertCircle className="mb-3 h-10 w-10 text-red-500" />
            <h2 className="text-lg font-semibold">Admin Access Required</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Only Ranker administrators can upload and update standings data.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectFile = (selected: File | undefined) => {
    if (!selected) return;
    const extension = selected.name.toLowerCase().split(".").pop();
    if (extension !== "xls" && extension !== "xlsx") {
      toast.error("Please select an Excel .xls or .xlsx file");
      return;
    }
    setFile(selected);
    setPreview(null);
  };

  const previewUpload = async () => {
    if (!file) return toast.error("Please select an Excel file first");
    setLoading(true);
    try {
      const response = await rankerService.previewStandingsUpload(file);
      setPreview(response.data);
      if (response.success) toast.success(response.message);
      else toast.error(response.message);
    } catch (error: any) {
      toast.error(error?.message || "Could not preview the Excel file");
    } finally {
      setLoading(false);
    }
  };

  const upload = async () => {
    if (!file) return toast.error("Please select an Excel file first");
    setLoading(true);
    try {
      const response = await rankerService.uploadStandings(file);
      setPreview(response.data);
      if (response.success) {
        toast.success(response.message);
        setFile(null);
      } else {
        toast.error(response.message);
      }
    } catch (error: any) {
      toast.error(error?.message || "Could not upload the Excel file");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Upload Standings</h1>
          <p className="text-sm text-muted-foreground">
            Upload the 22-column Ranker standings Excel format. Existing T-ID/date records will be updated.
          </p>
        </div>
        <Button variant="outline" onClick={() => rankerService.downloadStandingsTemplate()}>
          <Download className="mr-2 h-4 w-4" />
          Download Template
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Excel Import
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex h-11 cursor-pointer items-center rounded-md border px-4 text-sm hover:bg-accent">
              <Upload className="mr-2 h-4 w-4" />
              Select Excel File
              <input
                type="file"
                accept=".xls,.xlsx"
                hidden
                onChange={(event) => selectFile(event.target.files?.[0])}
              />
            </label>
            {file && <span className="max-w-[260px] truncate text-sm text-muted-foreground">{file.name}</span>}
            <Button variant="outline" disabled={!file || loading} onClick={previewUpload}>Preview</Button>
            <Button disabled={!file || loading} onClick={upload}>Upload & Update</Button>
          </div>

          {preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Summary label="Valid rows" value={preview.previewRows ?? preview.preview?.length ?? 0} />
                <Summary label="Inserted" value={preview.insertedRows ?? 0} />
                <Summary label="Updated" value={preview.updatedRows ?? 0} />
                <Summary label="Duplicates" value={preview.duplicateRowsSkipped ?? 0} />
                <Summary label="Invalid" value={preview.invalidRowsSkipped ?? preview.errors?.length ?? 0} danger />
              </div>

              {preview.errors?.length > 0 && (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30">
                  {preview.errors.slice(0, 20).map((error: any, index: number) => (
                    <p key={index} className="text-xs text-red-700 dark:text-red-300">
                      Row {error.rowNumber}: {error.message}
                    </p>
                  ))}
                </div>
              )}

              {preview.preview?.length > 0 && (
                <div className="overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>T-ID</TableHead>
                        <TableHead>Store</TableHead>
                        <TableHead>Market</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Voice</TableHead>
                        <TableHead>BTS</TableHead>
                        <TableHead>HSI</TableHead>
                        <TableHead>MIM</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.preview.slice(0, 25).map((row: any, index: number) => (
                        <TableRow key={`${row.tid}-${row.year}-${row.month}-${row.day}-${index}`}>
                          <TableCell className="font-medium">{row.tid}</TableCell>
                          <TableCell>{row.storeName}</TableCell>
                          <TableCell>{row.market}</TableCell>
                          <TableCell>{row.month}/{row.day}/{row.year}</TableCell>
                          <TableCell>{row.voiceAchieved}/{row.voiceTarget}</TableCell>
                          <TableCell>{row.btsAchieved}/{row.btsTarget}</TableCell>
                          <TableCell>{row.hsiAchieved}/{row.hsiTarget}</TableCell>
                          <TableCell>{row.mimAchieved}/{row.mimTarget}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Summary({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${danger && value > 0 ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30" : "bg-muted/30"}`}>
      <div className="flex items-center gap-2">
        {danger ? <AlertCircle className="h-4 w-4 text-red-500" /> : <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <div className="mt-1 text-xl font-bold">{value}</div>
    </div>
  );
}
