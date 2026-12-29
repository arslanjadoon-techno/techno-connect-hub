/**
 * Mirrors TechnoComm.DTO.HousingLeaseJoined exactly (camelCased - ASP.NET's
 * default System.Text.Json naming policy). One row = one housing unit's full
 * lease record, joined across HousingLeaseData / HousingOwnersAccount /
 * HousingLandlord / HousingFinancialStaticFigures
 * / the pre-existing House registry (unitId == House.Id, joined live against
 * userManagementContext.Houses - no local HousingUnits table).
 *
 * Deliberately dropped vs. LeaseRecord (no backend equivalent - see
 * HousingLeasingController's GetHousingLeasingInfo select): marketManager,
 * marketManagerPhoneNumber, storeEmail, storePhoneNumber. storeAddress's
 * equivalent here is `address` (from House.Address).
 * Added: districtName (comes from the House's District nav property).
 */
export interface HousingLeaseRecord {
  unitId?: number | null;
  unitName?: string | null;
  marketName?: string | null;
  districtName?: string | null;
  address?: string | null;
  leaseIncrementPercentage?: string | null;
  contactNumber?: string | null;
  landlordCoi?: string | null;
  metroCoi?: string | null;
  bankInformation?: string | null;
  entityName?: string | null;
  ownerEmail?: string | null;
  tenantEmployeeId?: number | null;
  housePocName?: string | null;
  housePocPhone?: string | null;
  housePocEmail?: string | null;
  createdAt?: string | null;
  lease_Term?: string | null;
  start_Date?: string | null;
  expiry_Due?: string | null;
  isDeleted?: boolean | null;
  deletedAt?: string | null;
  // Kept but unused after the Appliances section moved to the structured
  // housing_appliances table (see HousingAppliance below).
  appliancesByOwner?: string | null;
  appliancesByTenant?: string | null;
  numberOfRooms?: number | null;
  numberOfRestrooms?: number | null;
  totalSqFt?: number | null;

  // HousingOwnersAccount
  ownerAccountNumber?: string | null;
  ownerRoutingNumber?: string | null;
  ownerStreetAddress?: string | null;
  ownerAptOrSuiteNumber?: string | null;
  ownerCity?: string | null;
  ownerState?: string | null;
  ownerZipCode?: string | null;
  ownerAccountHolderName?: string | null;
  ownerName?: string | null;
  ownerAccountTitle?: string | null;
  ownerPaymentMode?: string | null;
  ownerBankName?: string | null;
  ownerCheckAddress?: string | null;
  portalUsername?: string | null;
  portalPassword?: string | null;
  portalLink?: string | null;
  landlordId?: number | null;

  // HousingLandlord
  landLordName?: string | null;
  landLordContactNumber?: string | null;
  // Property Management (housing_property_management)
  propertyMgtName?: string | null;
  propertyMgtPointOfContact?: string | null;
  propertyMgtPhoneNumber?: string | null;
  propertyMgtEmail?: string | null;
  propertyMgtAddress?: string | null;
  landLordEmail?: string | null;
  landLordRemarks?: string | null;
  landLordAddress?: string | null;
  landLordIndividualOrCompany?: string | null;
  landLordPointOfContact?: string | null;
  website?: string | null;

  // HousingFinancialStaticFigures
  security_deposit?: number | null;
  noticeToVacate?: string | null;
  penaltyForBreakingLease?: string | null;
  lastMonthRentDeposit?: number | null;
  // Lives on the "Lease Agreement" card - moved here from the per-agreement
  // rent table (HousingLeaseRentAgreement also still has a rentDueDate field,
  // left unused, non-destructive).
  rentDueDate?: string | null;
  gracePeriodForRent?: string | null;
  renewalOption?: string | null;
  terminationNoticePeriod?: string | null;
  earlyTerminationByTenant?: string | null;
  houseOwnerAssociation?: string | null;
  emergencyMaintenanceContact?: string | null;
  movingInAssets?: string | null;
  assignmentDate?: string | null;
  leaseSignedBy?: string | null;
  registeredEmail?: string | null;
  takeOverDate?: string | null;
  commencementDateRent?: string | null;
  leaseStatus?: string | null;
  // Only ever set/updated by the backend when leaseStatus is saved as
  // "InActive" - left untouched on every other save.
  leaseStatusDate?: string | null;

  [key: string]: unknown;
}

export interface HousingTotalRent {
  month?: number | null;
  year?: string | null;
  total_payment?: number | null;
  total_rent?: number | null;
  total_cam?: number | null;
  total_adjustment?: number | null;
}

export interface HousingTotalRentPerUnitId {
  month?: number | null;
  year?: string | null;
  total_rent?: number | null;
  total_cam?: number | null;
  total_adjustment?: number | null;
  total_payment?: number | null;
  remarks?: string | null;
  acc_remarks?: string | null;
  acc_figures?: number | null;
  paid?: boolean | null;
}

export interface HousingUpcomingRentChange {
  unitId?: number | null;
  unitName?: string | null;
  marketName?: string | null;
  currentMonthlyRent?: number | null;
  currentCamCharges?: number | null;
  currentOtherCharges?: number | null;
  newMonthlyRent?: number | null;
  newCamCharges?: number | null;
  newOtherCharges?: number | null;
  effectiveDate: string;
}

/** Mirrors TechnoComm.Modal.HousingLeaseDocuments exactly (camelCased). */
export interface HousingLeaseDoc {
  id: number;
  unitId: number;
  documentUrl: string;
  fileType?: string | null;
  documentTitle?: string | null;
  documentType?: string | null;
  createdBy?: string | null;
  createdDate?: string | null;
  sortOrder?: number | null;
  [key: string]: unknown;
}

export interface HousingMissingDocsRequest {
  unitId: number;
  missingDocs: string[];
}

/** Mirrors TechnoComm.Modal.HousingLeaseExpirationRemarks exactly (camelCased). */
export interface HousingLeaseExpirationRemark {
  unitId?: number | null;
  remarksBy?: string | null;
  remarks?: string | null;
  remarksDate?: string | null;
  remarksEditDate?: string | null;
}

export interface HousingOwnersAccount {
  id?: number;
  [key: string]: unknown;
}

/** Raw shape returned by GET /GetRentalPaymentDetails?year=&month=&UnitId= - one row per lease per month. */
export interface HousingRentalPaymentDetail {
  unitId?: number | null;
  market?: string | null;
  unitName?: string | null;
  code?: string | null;
  address?: string | null;
  base_rent?: number | null;
  year?: string | number | null;
  month?: number | null;
  adjustment?: number | null;
  cam_charges?: number | null;
  other_charges?: number | null;
  cam_Reconciliation_Charges?: number | null;
  security_deposit_assignmentfee?: number | null;
  credit_available?: number | null;
  total_accounting_figure?: number | null;
  remarks?: string | null;
  accounting_remarks?: string | null;
  paymentConfirmation?: string | null;
  paid?: boolean | null;
  pay_date?: string | null;
  accountNumber?: string | null;
  routingNumber?: string | null;
  streetAddress?: string | null;
  accountTitle?: string | null;
  propertyOwnerName?: string | null;
  paymentMode?: string | null;
  bankName?: string | null;
  checkAddress?: string | null;
  /** Utilities from the rent agreement covering this month (display only). */
  utilities?: number | null;
}

export interface HousingFinancialMonthlyFiguresUpdate {
  UnitId: number;
  base_rent: number;
  year: string | number;
  month: number;
  adjustment: number;
  cam_charges: number;
  other_charges: number;
  utilities?: number | null;
  cam_Reconciliation_Charges: number;
  security_deposit_assignmentfee: number;
  credit_available: number;
  total_accounting_figure?: number;
  accounting_remarks?: string;
  paymentConfirmation?: string;
  paid: boolean;
  pay_date?: string | null;
  remarks?: string;
}

export interface NewHousingLeaseAgreement {
  unitId: number;
  propertyType?: string;
  monthlyRent: string | number;
  camCharges: string | number;
  adjustments?: string | number;
  otherCharges?: string | number;
  utilities?: string | number;
  rentDueDate?: string;
  paymentFrequency?: string;
  comments?: string;
  startDate: string;
  endDate: string;
}

export interface HousingLeaseRentAgreement {
  id?: number;
  unitId: number;
  startDate: string;
  endDate?: string | null;
  monthlyRent?: number | null;
  camCharges?: number | null;
  otherCharges?: number | null;
  utilities?: number | null;
  rentDueDate?: string | null;
  paymentFrequency?: string | null;
  comments?: string | null;
  [key: string]: unknown;
}

/** Mirrors Leasing's ReportTemplate - against HousingReportTemplatesDBSet. */
export interface HousingReportTemplate {
  id?: number;
  name: string;
  fields: string[];
}

/**
 * Mirrors TechnoComm.Controllers.HousingOccupantJoined exactly (camelCased).
 * One row = one employee's stay in a unit. moveOutDate == null means they
 * currently live there - a "Shift" closes this row out and opens a new one
 * on the destination unit (see HousingLeasingService.shiftHousingOccupant),
 * so a unit's full occupant history is just every row with that unitId.
 */
export interface HousingOccupant {
  id: number;
  unitId: number;
  userId: number;
  employeeName?: string | null;
  employeeEmail?: string | null;
  employeePhone?: string | null;
  employeePersonalEmail?: string | null;
  moveInDate: string;
  moveOutDate?: string | null;
  status?: string | null;
  remarks?: string | null;
  pointOfContactUserId?: number | null;
  pointOfContactName?: string | null;
}

export interface AddHousingOccupantRequest {
  unitId: number;
  userId: number;
  moveInDate: string;
  remarks?: string | null;
  pointOfContactUserId?: number | null;
}

export interface SetHousingOccupantPointOfContactRequest {
  occupantId: number;
  pointOfContactUserId?: number | null;
}

export interface ShiftHousingOccupantRequest {
  occupantId: number;
  newUnitId: number;
  moveDate: string;
  remarks?: string | null;
}

export interface RemoveHousingOccupantRequest {
  occupantId: number;
  moveOutDate: string;
  remarks?: string | null;
}

/** Mirrors TechnoComm.Modal.HousingAppliance exactly (camelCased). One row per
 * appliance per unit - replaces the old free-text appliancesByOwner/Tenant
 * fields with a structured per-item Landlord/Tenant assignment. */
export interface HousingAppliance {
  id?: number;
  unitId: number;
  applianceName: string;
  responsibleParty: string;
  isCustom: boolean;
}

export interface SaveHousingAppliancesRequest {
  unitId: number;
  appliances: {
    applianceName: string;
    responsibleParty: string;
    isCustom: boolean;
  }[];
}

/** The six utility types shown on the Manage Utilities page, matching the
 * user's existing "Mastersheet" tabs. Keys match the backend's HousingUtilityType
 * enum member names (sent/received via their [Description] label, e.g. "Water & Sewer"). */
export const HOUSING_UTILITY_TYPES = [
  "Electricity",
  "Water & Sewer",
  "Gas",
  "Internet",
  "Dumpster",
  "Renters Insurance",
] as const;
export type HousingUtilityTypeLabel = (typeof HOUSING_UTILITY_TYPES)[number];

/** Mirrors TechnoComm.Controllers.HousingUtilityRow exactly (camelCased). One
 * row per house for the currently-selected utility type - houses with no saved
 * row yet still come back, with the utility fields null, so the page can offer
 * them for first-time entry via saveHousingUtility. */
export interface HousingUtilityRow {
  unitId: number;
  code?: string | null;
  unitName?: string | null;
  address?: string | null;
  marketName?: string | null;
  utilityType: string;
  vendor?: string | null;
  accountNumber?: string | null;
  username?: string | null;
  password?: string | null;
  autoPay?: string | null;
  accName?: string | null;
  contractRate?: string | null;
  expiry?: string | null;
  isActive: boolean;
}

export interface SaveHousingUtilityRequest {
  unitId: number;
  utilityType: string;
  vendor?: string | null;
  accountNumber?: string | null;
  username?: string | null;
  password?: string | null;
  autoPay?: string | null;
  accName?: string | null;
  contractRate?: string | null;
  expiry?: string | null;
  /** Omit to leave the current status unchanged. */
  isActive?: boolean;
}
