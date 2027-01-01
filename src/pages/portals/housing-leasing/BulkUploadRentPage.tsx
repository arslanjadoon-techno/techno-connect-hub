import { useState } from "react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { housingLeasingService } from "@/services/portals/housing-leasing";
import BulkUploadCard from "./components/BulkUploadCard";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const YEARS = Array.from({ length: 10 }, (_, i) => 2026 + i);

// Header names must match what HousingLeasingController.BulkUpload reads.
const RENT_TEMPLATE_COLUMNS = [
  "CODE",
  "Base Rent",
  "Utilities",
  "Adjustment",
  "CAM Charges",
  "Other Charges",
  "CAM Reconciliation Charges",
  "Security Deposit/Assignment Fee",
  "Credit Available",
  "Status",
  "Remarks",
];

function downloadRentTemplate() {
  const worksheet = XLSX.utils.aoa_to_sheet([RENT_TEMPLATE_COLUMNS]);
  worksheet["!cols"] = RENT_TEMPLATE_COLUMNS.map((h) => ({ wch: Math.max(h.length + 4, 14) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "Housing_Template_Rent.xlsx",
  );
}

export default function BulkUploadRentPage() {
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");

  return (
    <div className="animate-fade-in pb-8">
      <BulkUploadCard
        title="Upload Rent Excel File"
        keyLabel="Code"
        canUpload={Boolean(year && month)}
        onUpload={(file) => housingLeasingService.bulkUploadRent(file, year, month)}
        controls={
          <>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="h-11 w-44">
                <SelectValue placeholder="Select Month" />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-11 w-36">
                <SelectValue placeholder="Select Year" />
              </SelectTrigger>
              <SelectContent>
                {YEARS.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        extraAction={
          <Button variant="outline" className="h-11 shrink-0 sm:w-52" onClick={downloadRentTemplate}>
            <Download className="mr-1.5 h-4 w-4" /> Download Template
          </Button>
        }
      />
    </div>
  );
}
