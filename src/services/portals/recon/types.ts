export interface GetLoomisParams {
  fromDate?: string;
  toDate?: string;
  market?: string;
}

export interface LoomisApiRecord {
  id: number;
  market?: string | null;
  storeCode?: string | null;
  account?: string | null;
  bank?: string | null;
  bankName?: string | null;
  customer?: string | null;
  location?: string | null;
  locationFriendlyName?: string | null;
  safe?: string | null;
  safeFriendlyName?: string | null;
  serial?: string | null;
  businessDate?: string | null;
  transmittedOn?: string | null;
  validatedChangePurchaseManualDropsTotal?: number | null;
  validatedManualDropsTotal?: number | null;
  validatedDropsTotal?: number | null;
  validatedDropsBeforePickup?: number | null;
  validatedDropsAfterPickup?: number | null;
  changePurchaseTotal?: number | null;
  loomisPickup?: number | null;
  pickupOn?: string | null;
  pickupVerified?: boolean | null;
  pickupVerifiedOn?: string | null;
  reconDate?: string | null;
}

export interface LoomisReportRow {
  id: number;
  market: string;
  storeCode: string;
  account: string;
  storeName: string;
  bankName: string;
  customer: string;
  location: string;
  locationFriendlyName: string;
  safe: string;
  safeFriendlyName: string;
  serial: string;
  /** Raw business date and time in 24-hour format (YYYY-MM-DD HH:mm:ss). */
  businessDate: string;
  /** Transmission timestamp in 24-hour format (YYYY-MM-DD HH:mm:ss) or null. */
  transmittedOn: string | null;
  validatedCpMd: number;
  validatedMd: number;
  validatedDrops: number;
  vdBeforePickup: number;
  vdAfterPickup: number;
  changePurchaseTotal: number;
  loomisPickup: number;
  pickupOn: string | null;
  pickupVerified: boolean;
  pickupVerifiedOn: string | null;
  reconDate: string;
}

export interface GetSalesReportParams {
  fromDate?: string;
  toDate?: string;
  market?: string;
}

export interface SalesReportApiRecord {
  id: number;
  marketId?: string | null;
  market?: string | null;
  customerNumber?: string | null;
  customer?: string | null;
  company?: string | null;
  invoiceDate?: string | null;
  tangibleQuantity?: number | null;
  tangibleRevenue?: number | null;
  tangibleCost?: number | null;
  tangibleProfit?: number | null;
  serialQuantity?: number | null;
  serialRevenue?: number | null;
  serialCost?: number | null;
  serialProfit?: number | null;
  serviceQuantity?: number | null;
  serviceRevenue?: number | null;
  serviceCost?: number | null;
  serviceProfit?: number | null;
  paymentQuantity?: number | null;
  paymentRevenue?: number | null;
  paymentCost?: number | null;
  paymentProfit?: number | null;
  pettyCash?: number | null;
  totalTax?: number | null;
  totalPpTax?: number | null;
  cashPaid?: number | null;
  creditPaid?: number | null;
  debitPaid?: number | null;
  financePaid?: number | null;
  otherPaid?: number | null;
  totalRevenue?: number | null;
  cashSale?: number | null;
  cardSale?: number | null;
}

export interface SalesReportRow {
  id: number;
  market: string;
  storeCode: string;
  customer: string;
  company: string;
  invDate: string;
  tangibleQty: number;
  tangibleRev: number;
  tangibleCost: number;
  tangibleProfit: number;
  serialQty: number;
  serialRev: number;
  serialCost: number;
  serialProfit: number;
  serviceQty: number;
  serviceRev: number;
  serviceCost: number;
  serviceProfit: number;
  paymentQty: number;
  paymentRev: number;
  paymentCost: number;
  paymentProfit: number;
  pettyCash: number;
  totalTax: number;
  totalPpTax: number;
  cashPaid: number;
  creditPaid: number;
  debitPaid: number;
  financePaid: number;
  otherPaid: number;
  totalRevenue: number;
  cashSale: number;
  cardSale: number;
}

export type CardPointerStatus = string;

export interface GetCardPointParams {
  fromDate?: string;
  toDate?: string;
  market?: string;
}

export interface CardPointApiRecord {
  transactionNumber?: string | null;
  market?: string | null;
  storeCode?: string | null;
  location?: string | null;
  transactionDate?: string | null;
  method?: string | null;
  cardHolderName?: string | null;
  brand?: string | null;
  lastFourDigits?: string | null;
  amount?: number | null;
  authCode?: string | null;
  status?: string | null;
}

export interface CardPointerRow {
  id: string;
  date: string;
  market: string;
  storeCode: string;
  location: string;
  storeName: string;
  transactionNo: string;
  method: string;
  name: string;
  brand: string;
  last4: string;
  amount: number;
  authCode: string;
  status: CardPointerStatus;
}

export interface ReconFileType {
  id: number;
  name: string;
  description: string;
}

export interface ReconUploadResult {
  fileType: number;
  fileName: string;
  totalRows: number;
  insertedRows: number;
  updatedRows: number;
  duplicateRows: number;
  lockedRows?: number;
  message?: string | null;
}

export interface ReconManualEntryRequest {
  entryType: number;
  entryDate: string;
  market?: string | null;
  storeCode: string;
  storeName?: string | null;
  company?: string | null;
  category?: string | null;
  description?: string | null;
  quantity?: number | null;
  amount?: number | null;
  actualAmount?: number | null;
  status?: string | null;
  empCode?: string | null;
  empName?: string | null;
  receipt?: string | null;
  emailLink?: string | null;
  dmMm?: string | null;
  approval?: string | null;
  managementApproval?: string | null;
  remarks?: string | null;
}

export interface ReconManualEntry extends ReconManualEntryRequest {
  id: number;
  attachments?: string | null;
}

export interface ReconMappingType {
  id: number;
  name: string;
  fieldTypeId?: number | null;
}

export interface ReconMappingRequest {
  mappingTypeId: number;
  mappingKey: string;
  market?: string | null;
  storeCode?: string | null;
  storeName?: string | null;
  account?: string | null;
  bankAccount?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

export interface ReconMapping extends ReconMappingRequest {
  id: number;
}


export interface ReconManualAdjustmentRequest {
  storeCode: string;
  salesDate: string;
  type: "Cash" | "Card";
  chargeback: number | null;
  expense: number | null;
  short: number | null;
  over: number | null;
  cashInHand: number | null;
}

export interface ReconManualAdjustment extends ReconManualAdjustmentRequest {
  id: number;
  accCoverage?: number | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface ReconDashboardRow {
  name: string;
  market?: string | null;
  date?: string | null;
  sales: number;
  received: number;
  difference: number;
  days: number;
  pendingDays: number;
  age: number;
  fields?: Record<string, number> | null;
}

export interface ReconDashboard {
  sales: number;
  received: number;
  difference: number;
  storeDays: number;
  reconciledDays: number;
  pendingStores: number;
  notStartedDays: number;
  stores: string[];
  oldestPending?: string | null;
  daily: ReconDashboardRow[];
  byType: ReconDashboardRow[];
  aging: ReconDashboardRow[];
  topStores: ReconDashboardRow[];
  markets: ReconDashboardRow[];
  pendingItems: ReconDashboardRow[];
  storeRows: ReconDashboardRow[];
}

export interface ReconManualVerify {
  sourceId?: number | null;
  storeCode?: string | null;
  salesDate?: string | null;
  amount?: number | null;
}

export interface ReconBankDeposit {
  id: number;
  account?: string | null;
  postedDate?: string | null;
  credit?: number | null;
}

export interface ReconLock {
  id?: number;
  fieldTypeId: number;
  tatDays: number;
  allowFrom?: string | null;
  allowTo?: string | null;
  isActive: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface ReconSetting {
  id: number;
  name: string;
  value: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface ReconAdjustmentDetailLine {
  targetStoreCode: string;
  targetDate: string;
  targetReconTypeId: number | null;
  targetFieldTypeId: number | null;
  amount: number;
  adjustmentTypeId: number | null;
  ntid: string | null;
}

export interface ReconAdjustmentDetailRequest {
  reconType: "Cash" | "Card";
  storeCode: string;
  salesDate: string;
  field: string;
  baseAmount: number;
  remarks: string | null;
  lines: ReconAdjustmentDetailLine[];
}

export interface ReconAdjustmentDetail extends ReconAdjustmentDetailLine {
  id: number;
  reconType: "Cash" | "Card";
  storeCode: string;
  salesDate: string;
  field: string;
  baseAmount: number;
  remarks: string | null;
}

export interface ReconAccessItem {
  pageTypeId: number;
  accessTypeId: number;
  fieldTypeId?: number | null;
}

export interface ReconUserAccess {
  isAdmin: boolean;
  access: ReconAccessItem[];
}

export interface ReconAccessTypes {
  pageTypes: ReconMappingType[];
  accessTypes: ReconMappingType[];
}

export interface ReconUser {
  id: number;
  fullName: string;
  email: string;
  isAdmin: boolean;
}
