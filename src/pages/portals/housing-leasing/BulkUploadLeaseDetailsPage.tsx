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

const SECTIONS = [
  "General Information",
  "Tenant Details",
  "Landlord Details",
  "Rent Details/Method",
  "Billing Details",
  "Lease Agreement",
  "Room Specification",
] as const;

// Mirrors HousingLeaseDetailExcelTemplate (Enums/HousingLeaseEnums.cs) exactly -
// "UNIT ID" instead of Leasing's "TECH ID". Appliances Details (structured,
// 8 fixed rows per unit in a separate table) and Occupants (needs Emp ID ->
// user-id resolution plus the duplicate-active-assignment rule) don't fit
// this one-row-per-unit upsert pattern and aren't bulk-uploadable yet.
const SECTION_COLUMNS: Record<string, string[]> = {
  "General Information": [
    "UNIT ID",
    "Market",
    "District",
    "Lease Start Date",
    "Lease Expiry Date",
    "Take Over Date",
    "Commencement Date Rent",
    "Lease Type",
    "Lease Signed By",
    "Lease Status",
    "Status Date",
  ],
  "Tenant Details": [
    "UNIT ID",
    "Lessee/Signatory Name",
    "Employee ID",
    "House POC Name",
    "House POC Phone",
    "House POC Email",
  ],
  "Landlord Details": ["UNIT ID", "Landlord/Residence Name", "POC Name", "POC Email", "Website"],
  "Rent Details/Method": [
    "UNIT ID",
    "Base Rent",
    "CAM",
    "Utilities",
    "Other Charges",
    "Rent Start Date",
    "Rent End Date",
    "Payment Frequency",
  ],
  "Billing Details": [
    "UNIT ID",
    "Payment Method",
    "Account Title",
    "Routing Number",
    "Account Number",
    "Bank Name",
    "Address",
    "Username",
    "Password",
    "Portal Link",
  ],
  "Lease Agreement": [
    "UNIT ID",
    "Security Deposit",
    "Notice to Vacate",
    "Penalty for Breaking Lease",
    "Last Month Rent Deposit",
    "Rent Due Date",
    "Grace Period for Rent",
    "Renewal Option",
    "Termination Notice Period",
    "Early Termination by Tenant",
    "House Owner Association",
    "Emergency Repair/Maintenance Contact",
    "Moving-in Assets (Keys, Remotes)",
  ],
  "Room Specification": ["UNIT ID", "No. of Rooms", "No. of Restrooms", "Total Sq.Ft."],
};

function downloadTemplate(section: string) {
  const columns = SECTION_COLUMNS[section];
  if (!columns) return;

  const groupRow = ["", ...columns.slice(1).map((_, i) => (i === 0 ? section : ""))];
  const worksheet = XLSX.utils.aoa_to_sheet([groupRow, columns]);
  if (columns.length > 2) {
    worksheet["!merges"] = [{ s: { r: 0, c: 1 }, e: { r: 0, c: columns.length - 1 } }];
  }
  worksheet["!cols"] = columns.map((h) => ({ wch: Math.max(h.length + 4, 14) }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `Housing_Template_${section.replace(/\s+/g, "_")}.xlsx`,
  );
}

export default function BulkUploadLeaseDetailsPage() {
  const [section, setSection] = useState("");

  return (
    <div className="animate-fade-in pb-8">
      <BulkUploadCard
        title="Upload Lease Details Excel File"
        canUpload={Boolean(section)}
        onUpload={(file) => housingLeasingService.bulkUploadLeaseDetails(file, section)}
        controls={
          <Select value={section} onValueChange={setSection}>
            <SelectTrigger className="h-11 w-64">
              <SelectValue placeholder="Select Section" />
            </SelectTrigger>
            <SelectContent>
              {SECTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        extraAction={
          section ? (
            <Button variant="outline" className="h-11" onClick={() => downloadTemplate(section)}>
              <Download className="mr-1.5 h-4 w-4" /> Download Template
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
