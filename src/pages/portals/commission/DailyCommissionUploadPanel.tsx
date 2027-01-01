import { useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Download, List, Loader2, RefreshCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  dailyCommissionFilterService,
  type CommissionUpload,
  type CommissionUploadType,
} from "@/services/portals/commission/daily-commission-filter.service";
import AffirmTransactionsDialog from "./AffirmTransactionsDialog";

const UPLOADS: { type: CommissionUploadType; title: string; accept: string; sheet: string }[] = [
  {
    type: "adr",
    title: "ADR",
    accept: ".csv",
    sheet:
      "Activation Detail .csv from RTPOS (marketid ... actdate ... username ... mrc). Replaces all old ADR data",
  },
  {
    type: "sdr",
    title: "SDR",
    accept: ".csv",
    sheet:
      "Sales Detailed (Raw) .csv from RTPOS (marketid ... adduser ... adddate ... principle). Replaces all old SDR data",
  },
  {
    type: "retention",
    title: "Retention",
    accept: ".xlsx",
    sheet:
      "'95 Day Jun by Nabeel' sheet: Employee Name, NTID, 35-185Day DCS Retention, then NTID / Features Sold / Retained / 95 Day Retention in K-N. First sheet of an .xlsx file",
  },
  {
    type: "eligibility",
    title: "Eligibility",
    accept: ".xlsx",
    sheet:
      "'Eligibility Sheet': NAME, NTID, Start Date ... Active Status Shared by Kiran in L, Market / NTID in N-O. First sheet of an .xlsx file",
  },
  {
    type: "writeups",
    title: "Write-Ups Retractors",
    accept: ".xlsx",
    sheet:
      "'Write-Ups Chargebacks' sheet: Date, NTID, Employee Name, Market, Amount. Enter each retractor as a positive amount; it is deducted from Final Sales Points. Matched by NTID, Market may be blank. Replaces all old Write-Ups data",
  },
  {
    type: "other_spiff",
    title: "Other Spiff",
    accept: ".xlsx",
    sheet:
      "'Other Spiff' sheet: Date, NTID, Employee Name, Market, Total OTHER SPIFF. Added to Sales Points. Matched by NTID, Market may be blank. Replaces all old Other Spiff data",
  },
  {
    type: "contest",
    title: "Contest",
    accept: ".xlsx",
    sheet:
      "'Contest' sheet: Date, NTID, Employee Name, Market, Contest Payout. Shown in its own column and added to Final Sales Points After Deduction (not to Sales Points). Counted once per NTID, Market may be blank. Replaces all old Contest data",
  },
  {
    type: "affirm",
    title: "Affirm",
    accept: ".xlsx",
    sheet:
      "Affirm export, one sheet: Market, StoreID, Store Name, Emp ID, Invoice #, Invoice Date, Application No, Finance Company, Invoice Amount, Approved Amount, Financed Amount, Non-Financed Amount. Each positive Financed Amount pays $3 to its NTID + Market; a negative cancels the earliest positive of the same NTID and amount. Added to Sales Points. Replaces all old Affirm data",
  },
];

/* Demo file per upload: the real header row and two made-up rows */
const TEMPLATES: Record<
  CommissionUploadType,
  { file: string; sheet: string; rows: unknown[][]; dateCols?: string[] }
> = {
  adr: {
    file: "ADR_template.csv",
    sheet: "ADR",
    rows: [
      [
        "marketid",
        "storeid",
        "company",
        "custid",
        "invno",
        "serial",
        "item",
        "mobile",
        "actdate",
        "account",
        "ported",
        "portptn",
        "reference",
        "sim",
        "reference1",
        "custname",
        "promoname",
        "linetype",
        "status",
        "source",
        "plantype",
        "accounttype",
        "term",
        "prodline",
        "itmdesc",
        "username",
        "acttype",
        "plancode",
        "plantype1",
        "grouptype",
        "plandesc",
        "mrc",
      ],
      [
        "ARIZONA",
        "TECH10001",
        "100 MAIN ST",
        "10001",
        "50001",
        "'350000000000001",
        "'610000000001",
        "6020000001",
        "11/1/2026 12:26",
        "300000001",
        "F",
        "",
        "51900000001",
        "8901260000000000001F",
        "51900000001",
        "J*** D***",
        "New Line",
        "Both (V&D)",
        "Active",
        "Inventory",
        "Individual",
        "Prime",
        "1 Year",
        "METROPCS",
        "DEMO PHONE BLK",
        "ABC12345",
        "New Activation",
        "DEMO55",
        "Voice",
        "Individual",
        "DEMO UNLIMITED PLAN",
        "55",
      ],
      [
        "DALLAS",
        "TECH10002",
        "200 ELM ST",
        "10002",
        "50002",
        "'350000000000002",
        "'610000000002",
        "2140000002",
        "11/2/2026 15:40",
        "300000002",
        "T",
        "",
        "51900000002",
        "8901260000000000002F",
        "51900000002",
        "M*** S***",
        "Upgrade",
        "Both (V&D)",
        "Active",
        "Inventory",
        "Individual",
        "Prime",
        "1 Year",
        "METROPCS",
        "DEMO PHONE WHT",
        "XYZ67890",
        "Upgrade",
        "DEMO40",
        "Voice",
        "Individual",
        "DEMO 40 PLAN",
        "40",
      ],
    ],
  },
  sdr: {
    file: "SDR_template.csv",
    sheet: "SDR",
    rows: [
      [
        "marketid",
        "custno",
        "company",
        "item",
        "itmdesc",
        "serial",
        "qty",
        "price",
        "minprice",
        "cost",
        "discount",
        "realprice",
        "taxable",
        "taxamount",
        "pptax",
        "subtotal",
        "profit",
        "adduser",
        "name",
        "lastname",
        "invno",
        "adddate",
        "custno1",
        "acttype",
        "arstat",
        "paytype",
        "prodline",
        "category",
        "subcategory",
        "paymentsku",
        "cashpaid",
        "creditcardpaid",
        "debitcardpaid",
        "financedpaid",
        "checkpaid",
        "otherpaid",
        "artraniid",
        "armastiid",
        "firstname",
        "lastname1",
        "tangible",
        "serialized",
        "stationid",
        "manufacturer",
        "color",
        "state",
        "region",
        "principle",
      ],
      [
        "ARIZONA",
        "10001",
        "100 MAIN ST",
        "DEMOCASE1",
        "DEMO PHONE CASE",
        "",
        "1",
        "29.99",
        "0",
        "5",
        "0",
        "29.99",
        "T",
        "2.4",
        "0",
        "29.99",
        "24.99",
        "ABC12345",
        "Demo",
        "User",
        "50001",
        "11/1/2026 12:30",
        "10001",
        "",
        "",
        "Cash",
        "ACCESSORIES",
        "Accessories",
        "Cases",
        "",
        "32.39",
        "0",
        "0",
        "0",
        "0",
        "0",
        "",
        "",
        "Demo",
        "User",
        "T",
        "F",
        "1",
        "DEMO",
        "Black",
        "AZ",
        "West",
        "DEMO",
      ],
      [
        "DALLAS",
        "10002",
        "200 ELM ST",
        "DEMOCHG1",
        "DEMO CHARGER",
        "",
        "1",
        "19.99",
        "0",
        "4",
        "0",
        "19.99",
        "T",
        "1.6",
        "0",
        "19.99",
        "15.99",
        "XYZ67890",
        "Demo",
        "User",
        "50002",
        "11/2/2026 15:45",
        "10002",
        "",
        "",
        "Card",
        "ACCESSORIES",
        "Accessories",
        "Chargers",
        "",
        "0",
        "21.59",
        "0",
        "0",
        "0",
        "0",
        "",
        "",
        "Demo",
        "User",
        "T",
        "F",
        "1",
        "DEMO",
        "White",
        "TX",
        "South",
        "DEMO",
      ],
    ],
  },
  retention: {
    file: "Retention_template.xlsx",
    sheet: "95 Day by Nabeel",
    rows: [
      [
        "Employee Name",
        "NTID",
        "35Day DCS Retention",
        "65Day DCS Retention",
        "95Day DCS Retention",
        "125Day DCS Retention",
        "155Day DCS Retention",
        "185Day DCS Retention",
        "",
        "",
        "NTID",
        "Sum of 95-Day Features Sold",
        "Sum of 95-Day Features MRC Retained",
        "95 Day Retention",
      ],
      [
        "Demo User One",
        "abc12345",
        0.9,
        0.85,
        0.8,
        0.75,
        0.7,
        0.65,
        "",
        "",
        "abc12345",
        90,
        55,
        0.6111,
      ],
      ["Demo User Two", "xyz67890", 1, 0.95, 0.9, 0.8, 0.75, 0.7, "", "", "xyz67890", 40, 30, 0.75],
    ],
  },
  eligibility: {
    file: "Eligibility_template.xlsx",
    sheet: "Eligibility Sheet",
    /* Excel date numbers, shown as dates */
    dateCols: ["C", "D"],
    rows: [
      [
        "NAME",
        "NTID",
        "Start DATe",
        "Start DATe_1",
        "Column12",
        "Column13",
        "Column14",
        "",
        "Market",
        "NTID",
        "Reps",
        "Active Status Shared by Kiran",
        "",
        "Market",
        "NTID",
      ],
      [
        "Demo User One",
        "ABC12345",
        46037,
        46037,
        "",
        "",
        "",
        "",
        "",
        "",
        "ABC12345",
        "Active",
        "",
        "ARIZONA",
        "ABC12345",
      ],
      [
        "Demo User Two",
        "XYZ67890",
        46174,
        46174,
        "",
        "",
        "",
        "",
        "",
        "",
        "XYZ67890",
        "Active",
        "",
        "DALLAS",
        "XYZ67890",
      ],
    ],
  },
  writeups: {
    file: "Write-Ups-Retractors_template.xlsx",
    sheet: "Write-Ups Chargebacks",
    rows: [
      ["Date", "NTID", "Employee Name", "Market", "Amount"],
      ["11/1/2026", "ABC12345", "Demo User One", "ARIZONA", 50.00],
      ["11/2/2026", "XYZ67890", "Demo User Two", "", 25.00],
    ],
  },
  other_spiff: {
    file: "Other-Spiff_template.xlsx",
    sheet: "Other Spiff",
    rows: [
      ["Date", "NTID", "Employee Name", "Market", "Total OTHER SPIFF"],
      ["11/1/2026", "ABC12345", "Demo User One", "ARIZONA", 100.00],
      ["11/2/2026", "XYZ67890", "Demo User Two", "DALLAS", 75.00],
    ],
  },
  affirm: {
    file: "Affirm_template.xlsx",
    sheet: "Sheet1",
    rows: [
      [
        "Market",
        "StoreID",
        "Store Name",
        "Emp ID",
        "Invoice #",
        "Invoice Date",
        "Application No",
        "Finance Company",
        "Invoice Amount",
        "Approved Amount",
        "Financed Amount",
        "Non-Financed Amount",
      ],
      ["DALLAS", "TECH10001", "100 MAIN ST", "ABC12345", "50001", "12/1/2026 10:15", "AB12-CD34", "A", 1200, "", 1000, 200],
      ["DALLAS", "TECH10001", "100 MAIN ST", "ABC12345", "50002", "12/3/2026 14:40", "EF56-GH78", "A", -1200, "", -1000, -200],
    ],
  },
  contest: {
    file: "Contest_template.xlsx",
    sheet: "Contest",
    rows: [
      ["Date", "NTID", "Employee Name", "Market", "Contest Payout"],
      ["11/1/2026", "ABC12345", "Demo User One", "ARIZONA", 500.00],
      ["11/2/2026", "XYZ67890", "Demo User Two", "DALLAS", 300.00],
    ],
  },
};

const downloadTemplate = (type: CommissionUploadType) => {
  const t = TEMPLATES[type];
  const sheet = XLSX.utils.aoa_to_sheet(t.rows);
  t.dateCols?.forEach((col) => {
    for (let row = 2; row <= t.rows.length; row++) {
      const cell = sheet[`${col}${row}`];
      if (cell) cell.z = "m/d/yyyy";
    }
  });
  if (t.file.endsWith(".csv")) {
    /* No BOM: the server reads the csv as Windows-1252, a BOM would break the first column name */
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([XLSX.utils.sheet_to_csv(sheet)], { type: "text/csv" }),
    );
    link.download = t.file;
    link.click();
    URL.revokeObjectURL(link.href);
    return;
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, t.sheet);
  XLSX.writeFile(book, t.file);
};

const dayLabel = (value?: string | null) => (value ? value.slice(0, 10) : "");

/* Write-Ups / Other Spiff / Contest: row counts and total of the active upload */
const adjustmentSummary = (u: CommissionUpload) => {
  const accepted = u.acceptedRows || u.rows || 0;
  const rejected = u.rejectedRows ?? 0;
  const total = Number(u.totalAmount ?? 0).toFixed(2);
  return `${accepted} accepted / ${rejected} rejected rows | Total $${total}`;
};

const isAdjustmentType = (type: CommissionUploadType) =>
  type === "writeups" || type === "other_spiff" || type === "contest" || type === "affirm";

/* Affirm: the audit total is the sum of Financed Amount, not a payout */
const affirmSummary = (u: CommissionUpload) =>
  `${u.acceptedRows || u.rows || 0} transactions | Financed $${Number(u.totalAmount ?? 0).toFixed(2)}`;

const uploadedLabel = (u?: CommissionUpload) =>
  u?.fileName ? `${u.fileName}${u.uploadedAt ? `, uploaded ${u.uploadedAt.slice(0, 16).replace("T", " ")}` : ""}` : "";

export default function DailyCommissionUploadPanel() {
  const [uploads, setUploads] = useState<CommissionUpload[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<CommissionUploadType | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [affirmOpen, setAffirmOpen] = useState(false);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = async () => {
    setLoading(true);
    try {
      setUploads(await dailyCommissionFilterService.getDailyCommissionUploads());
    } catch (e) {
      toast.error((e as Error).message || "Could not load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onUpload = async (type: CommissionUploadType, file: File) => {
    setUploading(type);
    try {
      const result = await dailyCommissionFilterService.dailyCommissionUpload(type, file);
      if (type === "affirm") {
        toast.success(
          `${affirmSummary(result)}. Old Affirm data replaced. Click Recalculate Sales Points to apply it.`,
        );
      } else if (isAdjustmentType(type)) {
        toast.success(
          `${adjustmentSummary(result)}. Old ${type.replace("_", " ")} data replaced. Click Recalculate Sales Points to apply it.`,
        );
      } else if (result.fromDate) {
        toast.success(
          `${result.rows} rows uploaded for ${dayLabel(result.fromDate)} to ${dayLabel(result.toDate)}. ${result.deleted ?? 0} old rows removed.`,
        );
      } else {
        toast.success(`${result.rows} rows uploaded. Old ${type} data replaced.`);
      }
      await load();
    } catch (e) {
      toast.error((e as Error).message || "Could not upload");
    } finally {
      setUploading(null);
      const input = fileRefs.current[type];
      if (input) input.value = "";
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await dailyCommissionFilterService.refreshDailyCommissionSummary();
      toast.success("Today's sales points calculated");
    } catch (e) {
      toast.error((e as Error).message || "Could not calculate");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Sales Points Uploads</h1>
          <p className="text-sm text-muted-foreground">
            ADR / SDR uploads replace the old rows of the days in the file. Retention, Eligibility,
            Write-Ups, Other Spiff, Contest and Affirm uploads replace all old data of that type. Uploads do not
            change sales points by themselves: click Recalculate Sales Points to apply them to today's
            sales points.
          </p>
        </div>
        <Button variant="outline" onClick={onRefresh} disabled={refreshing || uploading !== null}>
          {refreshing ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Recalculate Sales Points
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {UPLOADS.map((u) => {
          const up = uploads.find((x) => x.type === u.type);
          const rows = up?.rows ?? 0;
          const isAdjustment = isAdjustmentType(u.type);
          return (
            <Card key={u.type}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <div className="font-medium">{u.title}</div>
                  <div className="text-sm text-muted-foreground">
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : u.type === "affirm" && up && rows > 0 ? (
                      affirmSummary(up)
                    ) : isAdjustment && up && rows > 0 ? (
                      adjustmentSummary(up)
                    ) : (
                      `${rows} rows in database`
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{u.sheet}.</p>
                {u.type === "affirm" && uploadedLabel(up) && (
                  <p className="text-xs text-muted-foreground">Active upload: {uploadedLabel(up)}</p>
                )}
                <div className="flex flex-wrap gap-4">
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => downloadTemplate(u.type)}
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    Download template
                  </Button>
                  {u.type === "affirm" && (
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => setAffirmOpen(true)}
                      disabled={rows === 0}
                    >
                      <List className="mr-1 h-3.5 w-3.5" />
                      Transactions and unmatched report
                    </Button>
                  )}
                </div>
                <input
                  ref={(el) => {
                    fileRefs.current[u.type] = el;
                  }}
                  type="file"
                  accept={u.accept}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUpload(u.type, file);
                  }}
                />
                <Button
                  className="w-full"
                  onClick={() => fileRefs.current[u.type]?.click()}
                  disabled={uploading !== null || refreshing}
                >
                  {uploading === u.type ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  {uploading === u.type
                    ? "Uploading... (big files take a few minutes)"
                    : `Upload ${u.title}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <AffirmTransactionsDialog open={affirmOpen} onOpenChange={setAffirmOpen} />
    </div>
  );
}
