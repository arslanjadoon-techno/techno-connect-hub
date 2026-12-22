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
import { HOUSING_UTILITY_TYPES } from "@/services/portals/housing-leasing/types";
import BulkUploadCard from "./components/BulkUploadCard";

// Mirrors HousingUtilityExcelTemplate (Enums/HousingLeaseEnums.cs) - rows are
// keyed by the house's existing short Code (e.g. "AZ5453"), not Unit Id, since
// that's how the user's source Mastersheet identifies each house.
// "Status" is optional: Active / Inactive; blank keeps the current status
// (new rows default to Active).
const COLUMNS = [
  "Code",
  "Vendor",
  "Account Number",
  "User Name",
  "Password",
  "Auto Pay",
  "Acc Name",
  "Contract Rate",
  "Expiry",
  "Status",
];

function downloadTemplate(utilityType: string) {
  const groupRow = ["", ...COLUMNS.slice(1).map((_, i) => (i === 0 ? utilityType : ""))];
  const worksheet = XLSX.utils.aoa_to_sheet([groupRow, COLUMNS]);
  worksheet["!merges"] = [{ s: { r: 0, c: 1 }, e: { r: 0, c: COLUMNS.length - 1 } }];
  worksheet["!cols"] = COLUMNS.map((h) => ({ wch: Math.max(h.length + 4, 14) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `Utilities_Template_${utilityType.replace(/\s+/g, "_")}.xlsx`,
  );
}

export default function BulkUploadUtilitiesPage() {
  const [utilityType, setUtilityType] = useState("");

  return (
    <div className="animate-fade-in pb-8">
      <BulkUploadCard
        title="Upload Utilities Excel File"
        keyLabel="Code"
        canUpload={Boolean(utilityType)}
        onUpload={(file) => housingLeasingService.bulkUploadHousingUtilities(file, utilityType)}
        controls={
          <Select value={utilityType} onValueChange={setUtilityType}>
            <SelectTrigger className="h-11 w-full sm:flex-1">
              <SelectValue placeholder="Select Utility Type" />
            </SelectTrigger>
            <SelectContent>
              {HOUSING_UTILITY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        extraAction={
          <Button
            variant="outline"
            className="h-11 shrink-0 sm:w-52"
            disabled={!utilityType}
            onClick={() => downloadTemplate(utilityType)}
          >
            <Download className="mr-1.5 h-4 w-4" /> Download Template
          </Button>
        }
      />
    </div>
  );
}
