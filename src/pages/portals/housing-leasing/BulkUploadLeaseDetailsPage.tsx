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
  "Property Management",
  "Rent Details/Method",
  "Billing Details",
  "Lease Agreement",
  "Room Specification",
] as const;

// Mirrors HousingLeaseDetailExcelTemplate (Enums/HousingLeaseEnums.cs) exactly -
// "CODE" instead of Leasing's "TECH ID". Appliances Details (structured,
// 8 fixed rows per unit in a separate table) and Occupants (needs Emp ID ->
// user-id resolution plus the duplicate-active-assignment rule) don't fit
// this one-row-per-unit upsert pattern and aren't bulk-uploadable yet.
const SECTION_COLUMNS: Record<string, string[]> = {
  "General Information": [
    "CODE",
    "Market",
    "District",
    "Lease Start Date",
    "Lease Expiry Date",
    "Take Over Date",
    "Commencement Date Rent",
    "Lease Type",
    "Lease Signed By",
    "Registered Email",
    "Lease Status",
    "Status Date",
  ],
  "Tenant Details": [
    "CODE",
    "Lessee/Signatory Name",
    "Employee ID",
    "House POC Name",
    "House POC Phone",
    "House POC Email",
  ],
  "Landlord Details": [
    "CODE",
    "Landlord/Residence Name",
    "POC Name",
    "Contact Number",
    "POC Email",
    "Website",
  ],
  "Property Management": ["CODE", "POC Name", "Property Management Name", "Contact Number", "Email", "Address"],
  "Rent Details/Method": [
    "CODE",
    "Base Rent",
    "CAM",
    "Utilities",
    "Other Charges",
    "Rent Start Date",
    "Rent End Date",
    "Payment Frequency",
  ],
  "Billing Details": [
    "CODE",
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
    "CODE",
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
  "Room Specification": ["CODE", "No. of Rooms", "No. of Restrooms", "Total Sq.Ft."],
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
        keyLabel="Code"
        canUpload={Boolean(section)}
        onUpload={(file) => housingLeasingService.bulkUploadLeaseDetails(file, section)}
        controls={
          <Select value={section} onValueChange={setSection}>
            <SelectTrigger className="h-11 w-full sm:flex-1">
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
          <Button
            variant="outline"
            className="h-11 shrink-0 sm:w-52"
            disabled={!section}
            onClick={() => downloadTemplate(section)}
          >
            <Download className="mr-1.5 h-4 w-4" /> Download Template
          </Button>
        }
      />
    </div>
  );
}
