import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { exportToExcel } from "@/lib/excel-export";
import { Download } from "lucide-react";

export interface ReportRow {
  [key: string]: string | number;
  salesDate: string;
  storeCode: string;
  amount: number;
  type: string;
  ntid: string;
  employee: string;
  moved: string;
  remarks: string;
}

const COLUMNS: [keyof ReportRow & string, string][] = [["salesDate", "Date"], ["storeCode", "Tech ID"], ["amount", "Amount"], ["type", "Type"], ["ntid", "NTID"], ["employee", "Employee"], ["moved", "Moved"], ["remarks", "Remarks"]];

function money(value: number): string {
  if (!value) return "-";
  const formatted = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `(${formatted})` : formatted;
}

export function ReconColumnReport({ title, rows, onClose }: { title: string | null; rows: ReportRow[]; onClose: () => void }) {
  const columns = COLUMNS.filter(([key]) => key === "salesDate" || key === "storeCode" || key === "amount" || rows.some((r) => r[key]));
  const cell = "whitespace-nowrap border px-2 py-1.5 text-center";

  return (
    <Dialog open={!!title} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl">
        <DialogHeader className="flex-row items-center justify-between space-y-0 pr-8">
          <DialogTitle>{title} – Report</DialogTitle>
          <Button variant="outline" size="sm" disabled={!rows.length} onClick={() => exportToExcel(rows, columns.map(([key]) => key), Object.fromEntries(columns), { sheetName: "Report", fileName: `Recon_${title}_Report` })}>
            <Download className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        </DialogHeader>
        {rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No adjustments for the selected filters.</p> : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-muted text-xs">
              {columns.map(([key, label]) => (
                <th key={key} className={cell}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-muted/40">
                {columns.map(([key]) => (
                  <td key={key} className={key === "amount" ? `${cell} tabular-nums` : key === "remarks" ? "border px-2 py-1.5 text-center" : cell}>{key === "amount" ? money(r.amount) : r[key] || "-"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </DialogContent>
    </Dialog>
  );
}
