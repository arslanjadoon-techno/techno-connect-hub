import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, Loader2 } from "lucide-react";

const ALLOWED_TYPES = [
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

interface BulkUploadCardProps {
  title: string;
  /** Extra form controls (month/year selects, section select, etc.) rendered next to the file picker. */
  controls?: ReactNode;
  /** Extra action rendered after the Upload button (e.g. a "Download Template" button). */
  extraAction?: ReactNode;
  canUpload: boolean;
  onUpload: (file: File) => Promise<Record<string, string>>;
  /** Header of the results table's first column. */
  keyLabel?: string;
  /** Drop the card's own border/padding when it sits inside a dialog. */
  bare?: boolean;
  /** Called after an upload completes (e.g. to refresh a list behind a dialog). */
  onUploaded?: () => void;
}

export default function BulkUploadCard({
  title,
  controls,
  extraAction,
  canUpload,
  onUpload,
  keyLabel = "Unit ID",
  bare = false,
  onUploaded,
}: BulkUploadCardProps) {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [results, setResults] = useState<Array<[string, string]>>([]);
  const [processing, setProcessing] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!ALLOWED_TYPES.includes(selected.type)) {
      setFile(null);
      setMessage({ text: "Please upload a valid Excel file", ok: false });
      return;
    }
    setFile(selected);
    setResults([]);
    setMessage(null);
  };

  const handleUpload = async () => {
    if (!file) {
      setMessage({ text: "Please select a file first", ok: false });
      return;
    }
    if (!canUpload) {
      setMessage({ text: "Please fill in the required fields above", ok: false });
      return;
    }

    setProcessing(true);
    setMessage(null);
    setResults([]);
    try {
      const data = await onUpload(file);
      const entries = Object.entries(data ?? {});
      setResults(entries);
      const failed = entries.filter(([, v]) => isErrorResult(v)).length;
      if (entries.length === 0) {
        setMessage({ text: "No rows were processed - check the file matches the template.", ok: false });
      } else if (failed > 0) {
        setMessage({
          text: `${entries.length - failed} of ${entries.length} rows saved, ${failed} failed - see below.`,
          ok: false,
        });
      } else {
        setMessage({ text: `All ${entries.length} rows saved successfully.`, ok: true });
      }
      onUploaded?.();
    } catch (error) {
      setMessage({ text: (error as Error).message || "Error uploading file", ok: false });
    } finally {
      setProcessing(false);
    }
  };

  const Wrapper = bare ? "div" : Card;

  if (processing) {
    return (
      <Wrapper
        className={`flex flex-col items-center justify-center gap-3 ${bare ? "py-12" : "mx-auto max-w-4xl p-16"}`}
      >
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">Processing, please wait...</p>
      </Wrapper>
    );
  }

  return (
    <Wrapper className={`space-y-4 ${bare ? "" : "mx-auto max-w-4xl p-6"}`}>
      {title && <h1 className="font-display text-xl font-semibold">{title}</h1>}

      {/* Two fixed rows so nothing wraps unevenly: options + template on top,
          then the file picker (name gets the remaining width) + Upload. */}
      {(controls || extraAction) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {controls}
          {extraAction}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-4 text-sm hover:bg-accent sm:w-44">
          <Upload className="h-4 w-4" />
          {file ? "Change File" : "Select File"}
          <input
            type="file"
            accept=".xls,.xlsx"
            hidden
            onChange={handleFileChange}
            onClick={(e) => ((e.target as HTMLInputElement).value = "")}
          />
        </label>
        <div
          className="flex h-11 min-w-0 flex-1 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground"
          title={file?.name}
        >
          <span className="truncate">{file ? file.name : "No file selected"}</span>
        </div>
        <Button className="h-11 shrink-0 px-8" onClick={handleUpload} disabled={!file}>
          Upload
        </Button>
      </div>

      {message && (
        <p
          className={`text-sm font-medium ${message.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}
        >
          {message.text}
        </p>
      )}

      {results.length > 0 && (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                  {keyLabel}
                </th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
                  Result
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {results.map(([key, value]) => (
                <tr key={key} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium">{key}</td>
                  <td className={`px-3 py-2 ${isErrorResult(value) ? "text-destructive" : ""}`}>
                    {value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </Wrapper>
  );
}

function isErrorResult(value: string) {
  const v = String(value).toLowerCase();
  return v.startsWith("error") || v.startsWith("unsuccessful") || v === "not found";
}
