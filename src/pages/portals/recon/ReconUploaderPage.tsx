import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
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
import { reconAdminService, type ReconFileType, type ReconUploadResult } from "@/services/portals/recon";
import { exportToExcel } from "@/lib/excel-export";
import { CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { ReconAccess, ReconPage, useReconAccess } from "./useReconAccess";


const UPLOAD_TEMPLATES: Record<string, Record<string, string | number>> = {
  Loomis: {
    Bank: "Wells Fargo", Customer: "Techno Communications LLC", Location: "TECH4224", "Location (Friendly Name)": "4224 W INDIAN SCHOOL RD", Safe: "4224", "Safe (Friendly Name)": "TECH4224", Serial: "CU01616", "Business Date": "11/01/2026", TransmittedOn: "11/02/2026 02:00", "Validated+ChangePurchase+Manual Drops Total": 1500, "Validated+Manual Drops Total": 1500, "Validated Drops Total": 1500, "Validated Drops Before Pickup": 1500, "Validated Drops After Pickup": 0, "Change Purchase Total": 0, "Loomis Pickup": 1500,
  },
  CardPoint: {
    "Transaction #": "R305814036194", Location: "TECH2929A-PY-N MARKET ST", Date: "11/01/2026 09:03", Method: "SALE", Name: "DOE/JOHN", Brand: "PIN_DEBIT", "Last 4": "5619", Amount: 40, "Auth Code": "2176", Status: "PROCESSED", MID: "496126407881", Batch: "1001",
  },
  SalesReport: {
    "MARKET ID": "ARIZONA", "CUST NO": "TECH1255", COMPANY: "Techno Communications", "INV DATE": "11/01/2026", "TANGIBLE QTY": 1, "TANGIBLE REV": 100, "TANGIBLE COST": 60, "TANGIBLE PROFIT": 40, "SERIAL QTY": 0, "SERIAL REV": 0, "SERIAL COST": 0, "SERIAL PROFIT": 0, "SERVICE QTY": 0, "SERVICE REV": 0, "SERVICE COST": 0, "SERVICE PROFIT": 0, "PAYMENT QTY": 1, "PAYMENT REV": 50, "PAYMENT COST": 0, "PAYMENT PROFIT": 50, "PETTY CASH": 0, "TOTAL TAX": 8, "TOTALPP TAX": 0, "CASH PAID": 100, "CREDIT PAID": 50, "DEBIT PAID": 0, "FINANCE PAID": 0, "OTHER PAID": 0, "TOTAL REVENUE": 150,
  },
  Superior: {
    Date: "11/01/2026", Site: "Techno 3458", Branch: "Phoenix", Device: "SmartSafeS4 UG47555", Sales: 1200, Dispenses: 0, Refill: 0, "Deposit content / QTY": 25, "% fill": 10, Amount: 1200, Collection: 0, "Container Id": "C12345", "Pick Up forecast": "11/25/2026",
  },
  Brinks: {
    "Site ID": "12104", Department: "", Account: "XXXXXX1919", "Safe ID": "SP2022047007", "Transaction Date": "11/16/2026", "Device Validated Sales": 492, "Change Order": 0, "Manual Cash": 0, "Manual Check": 0, "Device Validated Subtotal": 492, "Sales Total": 492, "Account Total": 492,
  },
  Twg: {
    Location: "1010 Sperry", Safe: "CT09557", "Credit date": "2026-11-01", "Close date/time": "2026-11-02 02:02:00", "USD Total": 1036,
  },
  Bank: {
    MARKET: "DALLAS", TECH: "TECH5739", Acc: "7095", "Deposits /Credits": 86.46, "Withdrawals /Debits": "", Description: "ACH deposit Bankcard DAILY DEP", Date: "11/02/2026", Type: "Merchant",
  },
  Clover: {
    DATE: "11/01/2026", "TRANSACTION ID": "CLOVER", "TECH ID": "TECH7404", "STORE NAME": "7404 AIRLINE", AMOUNT: 1422.06,
  },
  Pioneer: {
    "Store Code": "TECH3219", "Transaction Date": "11/01/2026", "Merchant Id": "461084469698166", "TX Amount": 250, "Batch Date": "11/02/2026", "Charge Back": 0, Return: 0, "Charge Tr Date": "", Remarks: "",
  },
  BatchClosing: {
    "Tech ID": "TECH107", Date: "11/01/2026", Amount: 250, Market: "DALLAS",
  },
};

export default function ReconUploaderPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileTypes, setFileTypes] = useState<ReconFileType[]>([]);
  const [fileTypeId, setFileTypeId] = useState<string>("");
  const access = useReconAccess(ReconPage.Uploader, fileTypeId);
  const allowedTypes = fileTypes.filter((type) => access.canItem(ReconPage.Uploader, ReconAccess.View, String(type.id)));
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ message: string; data: ReconUploadResult } | null>(null);

  useEffect(() => {
    reconAdminService
      .getFileTypes()
      .then(setFileTypes)
      .catch((error) => toast.error(error instanceof Error ? error.message : "Failed to load file types."));
  }, []);

  const selectedFileType = fileTypes.find((x) => String(x.id) === fileTypeId);
  const canUpload = !!selectedFileType && !!file && !uploading;

  const template = selectedFileType ? UPLOAD_TEMPLATES[selectedFileType.name] : undefined;

  const handleDownloadTemplate = () => {
    if (!selectedFileType || !template) return;
    const headers = Object.keys(template);
    exportToExcel([template], headers, Object.fromEntries(headers.map((h) => [h, h])), { sheetName: selectedFileType.description, fileName: `${selectedFileType.description} Template` });
  };

  const handleUpload = async () => {
    if (!selectedFileType || !file) return;
    try {
      setUploading(true);
      setResult(null);
      const response = await reconAdminService.uploadFile(file, selectedFileType.id);
      setResult({ message: response.message, data: response.data });
      if (response.data?.lockedRows) toast.warning(response.data.message ?? "Some rows were skipped because their dates are locked.");
      else toast.success(response.message);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="w-full space-y-4 animate-fade-in pb-8">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Upload className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold">Recon Uploader</h1>
          <p className="text-sm text-muted-foreground">Upload vendor files (.xlsx, .xls, .csv)</p>
        </div>
      </div>

      <Card className="p-4 space-y-4 max-w-xl">
        <div className="space-y-1.5">
          <Label>Vendor</Label>
          <Select value={fileTypeId} onValueChange={(value) => { setFileTypeId(value); setResult(null); }}>
            <SelectTrigger className="h-9">
              <SelectValue placeholder="Select vendor" />
            </SelectTrigger>
            <SelectContent>
              {allowedTypes.map((fileType) => (
                <SelectItem key={fileType.id} value={String(fileType.id)}>
                  {fileType.description}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {template && (
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Required columns</p>
              <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
                <Download className="mr-1.5 h-4 w-4" /> Download Template
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(template).map((column) => (
                <span key={column} className="rounded border bg-background px-2 py-0.5 text-xs">
                  {column}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>File</Label>
          <Input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="h-9"
          />
        </div>

        {access.upload && <Button onClick={() => void handleUpload()} disabled={!canUpload}>
          {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
          {uploading ? "Uploading..." : "Upload"}
        </Button>}
      </Card>

      {result && (
        <Card className="p-4 max-w-xl space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            {result.data.fileName}
          </div>
          {!!result.data.lockedRows && <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">{result.data.message}</div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-center">
            {[
              ["Total", result.data.totalRows],
              ["Added", result.data.insertedRows],
              ["Updated", result.data.updatedRows],
              ["Duplicate", result.data.duplicateRows],
              ...(result.data.lockedRows ? [["Locked (skipped)", result.data.lockedRows]] : []),
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border p-2">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
