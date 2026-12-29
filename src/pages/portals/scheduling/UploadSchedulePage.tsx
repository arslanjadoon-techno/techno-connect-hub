import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { schedulingService, type ScheduleUploadResult } from "@/services/portals/scheduling";
import { formatDayHeader, SchedulingMessage, useScheduleAccess } from "./components";

export default function UploadSchedulePage() {
  const { access, error: accessError, loading: accessLoading } = useScheduleAccess();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ScheduleUploadResult | null>(null);

  if (accessLoading)
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (accessError) return <SchedulingMessage title="Scheduling unavailable" message={accessError} />;
  if (!access?.canUpload)
    return <SchedulingMessage title="Back office only" message="Only back office can upload weekly schedules." />;

  const selectFile = (selected?: File) => {
    if (!selected) return;
    const ext = selected.name.toLowerCase().split(".").pop();
    if (ext !== "xls" && ext !== "xlsx") {
      toast.error("Please select an Excel .xls or .xlsx file");
      return;
    }
    setFile(selected);
    setResult(null);
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await schedulingService.upload(file);
      setResult(res.data);
      toast.success(res.message);
      setFile(null);
    } catch (e: any) {
      toast.error(e?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-6 p-4 md:p-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Upload Schedule</h1>
        <p className="text-sm text-muted-foreground">
          Upload the weekly schedule workbook. Every sheet with an <b>NTID</b> header row is read (NTID, Name, one
          column per date, Market). Cells are saved exactly as written, one record per employee per week (Monday –
          Sunday). Uploading the same NTID and date again replaces the old value.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Excel Import
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <label className="flex h-10 cursor-pointer items-center rounded-md border px-4 text-sm hover:bg-accent">
            <Upload className="mr-2 h-4 w-4" />
            Select Excel File
            <input
              type="file"
              accept=".xls,.xlsx"
              hidden
              onChange={(e) => {
                selectFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {file && <span className="max-w-[300px] truncate text-sm text-muted-foreground">{file.name}</span>}
          <Button disabled={!file || uploading} onClick={upload}>
            {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Upload & Save
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              Saved {result.totalDaysSaved} days for {result.totalEmployees} employees ({result.totalWeekRows} weekly
              records)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sheet</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>Week</TableHead>
                  <TableHead className="text-right">Employees</TableHead>
                  <TableHead className="text-right">Days saved</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.sheets.map((s) => (
                  <TableRow key={s.sheetName}>
                    <TableCell className="font-medium">{s.sheetName}</TableCell>
                    <TableCell>
                      {s.fromDate && s.toDate
                        ? `${formatDayHeader(s.fromDate).date} – ${formatDayHeader(s.toDate).date}`
                        : "—"}
                    </TableCell>
                    <TableCell>{s.weekNumbers?.length ? s.weekNumbers.map((w) => `W${w}`).join(", ") : "—"}</TableCell>
                    <TableCell className="text-right">{s.employees}</TableCell>
                    <TableCell className="text-right">{s.daysSaved}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-md border p-3">
                <div className="text-xs text-muted-foreground">Linked to MIS users</div>
                <div className="text-xl font-semibold">{result.linkedEmployees}</div>
              </div>
              <div className="rounded-md border p-3">
                <div className="text-xs text-muted-foreground">Not linked (no MIS account)</div>
                <div className="text-xl font-semibold text-amber-600">{result.unlinkedNtids.length}</div>
              </div>
              <div className="rounded-md border p-3">
                <div className="text-xs text-muted-foreground">Older days linked now</div>
                <div className="text-xl font-semibold">{result.previouslyUnlinkedNowLinked}</div>
              </div>
            </div>

            {result.unlinkedNtids.length > 0 && (
              <div className="rounded-md border p-3 text-sm">
                <div className="mb-2 font-semibold">
                  NTIDs without an MIS account (saved; only back office sees them until the user is provisioned)
                </div>
                <div className="max-h-40 overflow-auto font-mono text-xs leading-relaxed">
                  {result.unlinkedNtids.join(", ")}
                </div>
              </div>
            )}

            {result.warnings.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/20">
                <div className="mb-2 flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  {result.warnings.length} warning(s)
                </div>
                <ul className="max-h-60 list-disc space-y-1 overflow-auto pl-5">
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
