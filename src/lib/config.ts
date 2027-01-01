/**
 * Centralised runtime configuration.
 *
 * The backend base URL lives in `.env` as `VITE_API_DEV_URL`.
 * Change it there (e.g. switching from local to production) and every
 * API call in the app picks it up automatically.
 */
const cleanBaseUrl = (value: unknown): string =>
  String(value || "")
    .trim()
    .replace(/\/$/, "");

export const API_BASE_URL = cleanBaseUrl(import.meta.env.VITE_API_DEV_URL) || "N/A";
// Chat and the main API must use the same origin by default. A dedicated URL
// remains supported for local development, but an accidental leading space or
// an omitted variable must not produce an invalid fetch/SignalR URL.
export const CHAT_API_BASE_URL =
  cleanBaseUrl(import.meta.env.VITE_CHAT_API_URL) || cleanBaseUrl(API_BASE_URL);
export const USER_MANAGEMENT_API_BASE_URL =
  (import.meta.env.VITE_USER_MANAGEMENT_API_URL as string | undefined) ||
  "https://misapis.active8wireless.com";

/** Auth endpoints (no `/api` prefix per backend contract). */
export const AUTH_PATHS = {
  login: "/auth/totp-login",
  totpLogin: "/auth/totp-login",
  totpVerify: "/auth/totp/verify",
  forgotPassword: "/auth/forgot-password",
  verifyOtp: "/auth/verify-otp",
  resetPasswordVerify: "/auth/reset-password/verify",
  resetPassword: "/auth/reset-password",
  twoFaSetup: "/auth/2fa/setup",
  twoFaVerifyEnable: "/auth/2fa/verify-and-enable",
  twoFaLoginVerify: "/auth/login/verify-2fa",
} as const;

/** Resource endpoints (under `/api`). */
export const USER_API_PATHS = {
  getAll: "/api/users/get-all",
  search: "/api/users/search",
  managerCandidates: "/api/users/manager-candidates",
  marketManagers: "/api/users/market-managers",
  user: (id: string | number) => `/api/users/${id}`,
  addUser: "/api/users/add",
  updateUser: "/api/users/update",
  deleteUser: "/api/users/delete",
  updatePassword: "/api/users/update-password",
  toggle2FaBypass: "/api/users/toggle-2fa-bypass",
  toggleActivationStatus: "/api/users/toggle-activation-status",
  reset2Fa: "/api/users/reset-2fa",
} as const;

export const STATE_API_PATHS = {
  getAll: "/api/states/get-all",
  state: (id: string | number) => `/api/states/${id}`,
  addState: "/api/states/add",
  updateState: "/api/states/update",
  deleteState: (id: string | number) => `/api/states/delete/${id}`,
} as const;

export const DISTRICT_API_PATHS = {
  getAll: "/api/districts/get-all",
  district: (id: string | number) => `/api/districts/${id}`,
  addDistrict: "/api/districts/add",
  updateDistrict: "/api/districts/update",
  deleteDistrict: (id: string | number) => `/api/districts/delete/${id}`,
} as const;

export const MARKET_API_PATHS = {
  getAll: "/api/markets/get-all",
  market: (id: string | number) => `/api/markets/${id}`,
  addMarket: "/api/markets/add",
  updateMarket: "/api/markets/update",
  deleteMarket: "/api/markets/delete",
} as const;

export const STORE_API_PATHS = {
  getAll: "/api/stores/get-all",
  getStoreDropdownList: "/api/stores/GetStoreDropdownList",
  store: (id: string | number) => `/api/stores/${id}`,
  addStore: "/api/stores/add",
  updateStore: "/api/stores/update",
  deleteStore: (id: string | number) => `/api/stores/delete/${id}`,
} as const;

export const HOUSE_API_PATHS = {
  getAll: "/api/houses/get-all",
  house: (id: string | number) => `/api/houses/${id}`,
  addHouse: "/api/houses/add",
  updateHouse: "/api/houses/update",
  deleteHouse: (id: string | number) => `/api/houses/delete/${id}`,
  importHouses: "/api/houses/import",
} as const;

export const EXTERNAL_TEAM_API_PATHS = {
  getAll: "/api/external-teams/get-all",
  state: (id: string | number) => `/api/external-teams/${id}`,
  addState: "/api/external-teams/add",
  updateState: "/api/external-teams/update",
  deleteState: "/api/external-teams/delete",
} as const;

export const DEPARTMENT_API_PATHS = {
  getAll: "/api/departments/get-all",
  department: (id: string | number) => `/api/departments/${id}`,
  addDepartment: "/api/departments/add",
  updateDepartment: "/api/departments/update",
  deleteDepartment: (id: string | number) => `/api/departments/delete/${id}`,
} as const;

export const HIRARCHY_API_PATHS = {
  getAll: "/api/users/get-all",
  getDistrictsByState: (id: string | number) => `/api/districts/state/${id}`,
  addUser: "/api/users/add",
  updateUser: "/api/users/update",
  deleteUser: "/api/users/delete",
} as const;

export const PORTAL_API_PATHS = {
  getAll: "/api/portals/get-all",
} as const;

export const PERMISSION_API_PATHS = {
  getAll: "/api/permissions/get-all",
  add: "/api/permissions/add",
} as const;

export const USER_PERMISSION_API_PATHS = {
  assign: "/api/user-permissions/assign",
  getByUserId: (userId: string | number) => `/api/user-permissions/${userId}`,
} as const;

export const PAYSLIP_API_PATHS = {
  getUnviewedByUserId: (userId: string | number) =>
    `/api/payslips/GetUnviewedPaySlipByUserId/${userId}`,
} as const;

export const COMMISSION_API_BASE_URL =
  (import.meta.env.VITE_COMMISSION_API_PROD_URL as string) || "";

export const LEASING_COMMISSION_API_BASE_URL =
  (import.meta.env.VITE_LEASING_COMMISSION_API_URL as string) || "";

export const COMMISSION_API_PATHS = {
  getEmployeeCommission: "/GetEmployeeCommission",
  getAllEmployeeCommissionMarketWise: "/GetAllEmployeeCommissionMarketWise",
  getAllEmployeeCommissionMarketWiseWithPagination:
    "/GetAllEmployeeCommissionMarketWiseWithPagination",
  getDailyCommission: "/api/DailyCommission/GetDailyCommission",
  getDashboard: "/GetDashboard",
  getDailyCommissionDashboard: "/api/DailyCommission/GetDashboard",
} as const;

export const DAILY_COMMISSION_FILTER_API_PATHS = {
  getAllDailyCommissionFilter: "/api/DailyCommission/GetAllDailyCommissionFilter",
  saveDailyCommissionFilter: "/api/DailyCommission/SaveDailyCommissionFilter",
  dailyCommissionParsePdf: "/api/DailyCommission/DailyCommissionParsePdf",
  deleteDailyCommissionFilter: (id: number, year: number, month: number) =>
    `/api/DailyCommission/DeleteDailyCommissionFilter/${id}?year=${year}&month=${month}`,
  getDailyCommissionSdrFilter: "/api/DailyCommission/GetDailyCommissionSdrFilter",
  saveDailyCommissionSdrFilter: "/api/DailyCommission/SaveDailyCommissionSdrFilter",
  refreshDailyCommissionSummary: "/api/DailyCommission/RefreshDailyCommissionSummary",
  getDailyCommissionConditionColumns: "/api/DailyCommission/GetDailyCommissionConditionColumns",
  getDailyCommissionColumnValues: (column: string) =>
    `/api/DailyCommission/GetDailyCommissionColumnValues/${encodeURIComponent(column)}`,
  getDailyCommissionUploads: "/api/DailyCommission/GetDailyCommissionUploads",
  dailyCommissionUpload: (type: string) => `/api/DailyCommission/DailyCommissionUpload/${type}`,
  getDailyCommissionAffirmTransactions: (unmatchedOnly: boolean) =>
    `/api/DailyCommission/GetDailyCommissionAffirmTransactions?unmatchedOnly=${unmatchedOnly}`,
} as const;

export const COMMISSION_ENGINE_API_PATHS = {
  getPlans: "/api/CommissionEngine/GetPlans",
  getPlan: (planId: number) => `/api/CommissionEngine/GetPlan/${planId}`,
  createPlan: "/api/CommissionEngine/CreatePlan",
  saveRules: (planId: number) => `/api/CommissionEngine/SaveRules/${planId}`,
  saveTypes: (planId: number) => `/api/CommissionEngine/SaveTypes/${planId}`,
  getSourceFields: "/api/CommissionEngine/GetSourceFields",
  getFieldValues: "/api/CommissionEngine/GetFieldValues",
  getUploads: (planId: number) => `/api/CommissionEngine/GetUploads/${planId}`,
  upload: (planId: number, uploadType: string) =>
    `/api/CommissionEngine/Upload/${planId}?uploadType=${encodeURIComponent(uploadType)}`,
  deleteUpload: (planId: number, uploadId: number) =>
    `/api/CommissionEngine/DeleteUpload/${planId}/${uploadId}`,
  run: (planId: number, tillDate: string | null) =>
    `/api/CommissionEngine/Run/${planId}${tillDate ? `?tillDate=${tillDate}` : ""}`,
  getRuns: (planId: number) => `/api/CommissionEngine/GetRuns/${planId}`,
  getRun: (runId: number) => `/api/CommissionEngine/GetRun/${runId}`,
  getLatestRun: (planId: number) => `/api/CommissionEngine/GetLatestRun/${planId}`,
} as const;

export const LEAVE_API_PATHS = {
  getAll: "/api/leave/get-all",
  myLeaves: "/api/leave/my-leaves",
  request: "/api/leave/request",
  approve: "/api/leave/approve",
  reject: "/api/leave/reject",
  cancel: "/api/leave/cancel",
  balances: "/api/leave/balances",
  types: "/api/leave/types",
  summary: "/api/leave/summary",
  leaveById: (id: string | number) => `/api/leave/${id}`,
} as const;

/**
 * Leasing portal - dedicated base URLs, mirroring LeasingFrontend's
 * appsettings.json "Leasing" section one-for-one instead of sharing the
 * generic API_BASE_URL. Each falls back to API_BASE_URL if not set.
 */
export const LEASING_API_BASE_URL = (import.meta.env.VITE_LEASING_URL as string) || API_BASE_URL;
export const LEASING_READ_API_BASE_URL =
  (import.meta.env.VITE_LEASING_READ_URL as string) || API_BASE_URL;
export const LEASING_AUTH_API_BASE_URL =
  (import.meta.env.VITE_LEASING_AUTH_URL as string) || API_BASE_URL;
export const LEASING_BULK_API_BASE_URL =
  (import.meta.env.VITE_LEASING_BULK_URL as string) || API_BASE_URL;
export const LEASING_UPLOAD_API_BASE_URL =
  (import.meta.env.VITE_LEASING_UPLOAD_URL as string) || API_BASE_URL;
export const LEASING_SHOPPER_API_BASE_URL =
  (import.meta.env.VITE_LEASING_SHOPPER_URL as string) || "";
export const LEASING_STORE_API_BASE_URL = (import.meta.env.VITE_LEASING_STORE_URL as string) || "";

export const LEASING_STORE_PATHS = {
  getMarketDemographics: "/MarketDemographics",
  setMarketLocation: "/MarketDemographics",
  getStores: "/Store",
  getMarkets: "/Market",
  addStore: "/AddStoreInLeasingDB",
} as const;

/**
 * Leasing portal endpoints - flat, PascalCase routes with no `/api` prefix,
 * matching LeasingController's actual [Route(...)] attributes exactly.
 */
export const LEASING_API_PATHS = {
  getLeasingInfo: "/GetLeasingInfo",
  postLeasingInfo: "/PostLeasingInfo",
  addStoreInLeasingDB: "/AddStoreInLeasingDB",
  postLeasingDocs: "/PostLeasingDocs",
  getLeasingDocs: "/GetLeasingDocs",
  uploadFile: "/UploadFile",
  deleteLeaseDocs: "/DeleteLeaseDocs",
  renameLeaseDocs: "/RenameLeaseDocs",
  reorderLeaseDocs: "/UpdateDocSortOrder",
  missingDocsList: "/MissingDocsList",
  addMissingDocsList: "/AddMissingDocsList",
  getMonthlyRentFigure: "/GetMonthlyRentFigure",
  getMonthlyRentFigureByTechId: "/GetMonthlyRentFigureByTechID",
  insertLeaseRentAgreement: "/InsertLeaseRentAgreement",
  getLeaseRentAgreement: "/GetLeaseRentAgreement",
  updateLeaseRentAgreement: "/UpdateLeaseRentAgreement",
  deleteLeaseRentAgreement: "/DeleteLeaseRentAgreement",
  addLeasingStore: "/AddLeasingStore",
  getLeaseExpirationRemarks: "/GetLeaseExpirationRemarks",
  getAllLeaseExpirationRemarks: "/GetAllLeaseExpirationRemarks",
  saveLeaseExpirationRemarks: "/SaveLeaseExpirationRemarks",
  populateRentInMonthlyTable: "/PopulateRentInMonthlyTable",
  getRentalPaymentDetails: "/GetRentalPaymentDetails",
  updateFinancialMonthlyFigures: "/UpdateFinancialMonthlyFigures",
  updateFinancialMonthlyFiguresRowWise: "/UpdateFinancialMonthlyFiguresRowWise",
  getUpcomingRentChanges: "/GetUpcomingRentChanges",
  getReportTemplates: "/ReportTemplates/GetReportTemplates",
  saveReportTemplate: "/ReportTemplates/SaveReportTemplate",
  deleteReportTemplate: "/ReportTemplates/DeleteReportTemplate",
  getBankingInfo: "/GetBankingInfo",
  postBankingInfo: "/PostBankingInfo",
  bulkUploadRent: "/BulkUpload",
  bulkUploadAccounting: "/BulkUploadAccounting",
  bulkUploadLeaseDetails: "/BulkUploadLeaseDetails",
} as const;

/**
 * Housing Leasing portal - full duplicate of the Leasing portal above, keyed
 * on UnitId (int, FK -> the pre-existing House registry's Id, same table the
 * Commission portal's Houses page manages via HOUSE_API_PATHS below) instead
 * of Leasing's TechId. Only the base-URL variants actually referenced by
 * housing-leasing.service.ts are mirrored here (LEASING_READ/AUTH/BULK/
 * SHOPPER/STORE_API_BASE_URL have no Housing equivalent).
 */
export const HOUSING_LEASING_API_BASE_URL =
  (import.meta.env.VITE_HOUSING_LEASING_URL as string) || API_BASE_URL;
export const HOUSING_LEASING_UPLOAD_API_BASE_URL =
  (import.meta.env.VITE_HOUSING_LEASING_UPLOAD_URL as string) || API_BASE_URL;

/**
 * Housing Leasing portal endpoints. Most routes now carry an "api/HousingLeasing"
 * prefix (added to HousingLeasingController itself) because several action names
 * are identical to their Leasing counterpart (GetMonthlyRentFigure,
 * GetLeaseRentAgreement, GetLeaseExpirationRemarks, etc.) - without a
 * distinguishing prefix those collided with LeasingController's bare routes
 * (ambiguous route match -> 500 at request time). The doc-management trio +
 * UploadFile stay unprefixed (handled by the shared FileUploadController,
 * untouched), and the report-template trio stays under HousingReportTemplatesController's
 * own "[controller]" prefix, mirroring Leasing's nested "/ReportTemplates/*" shape.
 */
export const HOUSING_LEASING_API_PATHS = {
  getHousingLeasingInfo: "/api/HousingLeasing/GetHousingLeasingInfo",
  postHousingLeasingInfo: "/api/HousingLeasing/PostHousingLeasingInfo",
  postHousingLeasingDocs: "/api/HousingLeasing/PostHousingLeasingDocs",
  getHousingLeasingDocs: "/api/HousingLeasing/GetHousingLeasingDocs",
  uploadFile: "/UploadFile",
  deleteHousingLeaseDocs: "/DeleteHousingLeaseDocs",
  renameHousingLeaseDocs: "/RenameHousingLeaseDocs",
  reorderHousingLeaseDocs: "/UpdateHousingDocSortOrder",
  missingDocsList: "/api/HousingLeasing/MissingDocsList",
  addMissingDocsList: "/api/HousingLeasing/AddMissingDocsList",
  getMonthlyRentFigure: "/api/HousingLeasing/GetMonthlyRentFigure",
  getMonthlyRentFigureByUnitId: "/api/HousingLeasing/GetMonthlyRentFigureByUnitId",
  insertLeaseRentAgreement: "/api/HousingLeasing/InsertLeaseRentAgreement",
  getLeaseRentAgreement: "/api/HousingLeasing/GetLeaseRentAgreement",
  updateLeaseRentAgreement: "/api/HousingLeasing/UpdateLeaseRentAgreement",
  deleteLeaseRentAgreement: "/api/HousingLeasing/DeleteLeaseRentAgreement",
  getLeaseExpirationRemarks: "/api/HousingLeasing/GetLeaseExpirationRemarks",
  getAllLeaseExpirationRemarks: "/api/HousingLeasing/GetAllLeaseExpirationRemarks",
  saveLeaseExpirationRemarks: "/api/HousingLeasing/SaveLeaseExpirationRemarks",
  populateRentInMonthlyTable: "/api/HousingLeasing/PopulateRentInMonthlyTable",
  getRentalPaymentDetails: "/api/HousingLeasing/GetRentalPaymentDetails",
  updateFinancialMonthlyFigures: "/api/HousingLeasing/UpdateFinancialMonthlyFigures",
  updateFinancialMonthlyFiguresRowWise: "/api/HousingLeasing/UpdateFinancialMonthlyFiguresRowWise",
  getUpcomingRentChanges: "/api/HousingLeasing/GetHousingUpcomingRentChanges",
  getBankingInfo: "/api/HousingLeasing/GetBankingInfo",
  postBankingInfo: "/api/HousingLeasing/PostBankingInfo",
  bulkUploadRent: "/api/HousingLeasing/BulkUpload",
  bulkUploadAccounting: "/api/HousingLeasing/BulkUploadAccounting",
  bulkUploadLeaseDetails: "/api/HousingLeasing/BulkUploadLeaseDetails",
  getHousingReportTemplates: "/HousingReportTemplates/GetHousingReportTemplates",
  saveHousingReportTemplate: "/HousingReportTemplates/SaveHousingReportTemplate",
  deleteHousingReportTemplate: "/HousingReportTemplates/DeleteHousingReportTemplate",
  getHousingOccupants: "/api/HousingLeasing/GetHousingOccupants",
  addHousingOccupant: "/api/HousingLeasing/AddHousingOccupant",
  shiftHousingOccupant: "/api/HousingLeasing/ShiftHousingOccupant",
  removeHousingOccupant: "/api/HousingLeasing/RemoveHousingOccupant",
  setHousingOccupantPointOfContact: "/api/HousingLeasing/SetHousingOccupantPointOfContact",
  getHousingAppliances: "/api/HousingLeasing/GetHousingAppliances",
  saveHousingAppliances: "/api/HousingLeasing/SaveHousingAppliances",
  getHousingUtilities: "/api/HousingLeasing/GetHousingUtilities",
  saveHousingUtility: "/api/HousingLeasing/SaveHousingUtility",
  bulkUploadHousingUtilities: "/api/HousingLeasing/BulkUploadHousingUtilities",
} as const;

export const RANKER_API_BASE_URL =
  cleanBaseUrl(import.meta.env.VITE_RANKER_API_URL as string) || API_BASE_URL;

export const RANKER_API_PATHS = {
  getAggregatedAchieved: "/GetAggregatedAchieved",
  getMonthlyAchieved: "/GetMonthlyAchieved",
  getGoalVsAchievement: "/GetGoalVsAchievement",
  standingsPreview: "/api/ranker/admin/standings/preview",
  standingsUpload: "/api/ranker/admin/standings/upload",
  standingsTemplate: "/api/ranker/admin/standings/template",
  wallOfFame: "/api/ranker/wall-of-fame",
  rankerManagers: "/api/ranker/managers",
} as const;

export const RECON_API_BASE_URL =
  cleanBaseUrl(import.meta.env.VITE_RECON_API_URL) || USER_MANAGEMENT_API_BASE_URL;

export const RECON_API_PATHS = {
  getLoomis: "/api/recon/GetLoomis",
  getCardPoint: "/api/recon/GetCardPoint",
  getSalesReport: "/api/recon/GetSalesReport",
  getSuperior: "/api/recon/GetSuperior",
  getBrinks: "/api/recon/GetBrinks",
  getTwg: "/api/recon/GetTwg",
  getBank: "/api/recon/GetBank",
  getClover: "/api/recon/GetClover",
  getPioneer: "/api/recon/GetPioneer",
  getBatchClosing: "/api/recon/GetBatchClosing",
  getFileTypes: "/api/recon/GetFileTypes",
  uploadFile: "/api/recon/UploadFile",
  getRecon: "/api/recon/GetRecon",
  getStoreWise: "/api/recon/GetStoreWise",
  getReconDashboard: "/api/recon/GetReconDashboard",
  saveReconAdjustment: "/api/recon/SaveReconAdjustment",
  getReconManualAdjustments: "/api/recon/GetReconManualAdjustments",
  getCardPointBankRtpos: "/api/recon/GetCardPointBankRtpos",
  saveReconManualAdjustment: "/api/recon/SaveReconManualAdjustment",
  getAdjustmentTypes: "/api/recon/GetAdjustmentTypes",
  addAdjustmentType: "/api/recon/AddAdjustmentType",
  updateAdjustmentType: "/api/recon/UpdateAdjustmentType",
  deleteAdjustmentType: "/api/recon/DeleteAdjustmentType",
  getReconAdjustmentDetails: "/api/recon/GetReconAdjustmentDetails",
  saveReconAdjustmentDetails: "/api/recon/SaveReconAdjustmentDetails",
  getManualEntryTypes: "/api/recon/GetManualEntryTypes",
  getManualEntries: "/api/recon/GetManualEntries",
  addManualEntry: "/api/recon/AddManualEntry",
  updateManualEntry: "/api/recon/UpdateManualEntry",
  deleteManualEntry: "/api/recon/DeleteManualEntry",
  deleteManualEntries: "/api/recon/DeleteManualEntries",
  uploadManualEntryAttachments: "/api/recon/UploadManualEntryAttachments",
  deleteManualEntryAttachment: "/api/recon/DeleteManualEntryAttachment",
  getManualEntryAttachmentUrl: "/api/recon/GetManualEntryAttachmentUrl",
  uploadManualEntries: "/api/recon/UploadManualEntries",
  getMappingTypes: "/api/recon/GetMappingTypes",
  getMappings: "/api/recon/GetMappings",
  getLatestSalesDate: "/api/recon/GetLatestSalesDate",
  getReconSettings: "/api/recon/GetReconSettings",
  saveReconSetting: "/api/recon/SaveReconSetting",
  getReconLocks: "/api/recon/GetReconLocks",
  saveReconLock: "/api/recon/SaveReconLock",
  getReconManualVerifyMatch: "/api/recon/GetReconManualVerifyMatch",
  getReconVerifyBankDeposits: "/api/recon/GetReconVerifyBankDeposits",
  saveReconManualVerify: "/api/recon/SaveReconManualVerify",
  addMapping: "/api/recon/AddMapping",
  uploadMappings: "/api/recon/UploadMappings",
  countFileData: "/api/recon/CountFileData",
  deleteFileData: "/api/recon/DeleteFileData",
  updateFileData: "/api/recon/UpdateFileData",
  saveReconBankDisregard: "/api/recon/SaveReconBankDisregard",
  updateMapping: "/api/recon/UpdateMapping",
  deleteMapping: "/api/recon/DeleteMapping",
  deleteMappings: "/api/recon/DeleteMappings",
  getCurrentReconUserAccess: "/api/recon/GetCurrentReconUserAccess",
  getReconAccessTypes: "/api/recon/GetReconAccessTypes",
  getReconUsers: "/api/recon/GetReconUsers",
  getReconUserAccessByUserId: "/api/recon/GetReconUserAccessByUserId",
  saveUserAccess: "/api/recon/SaveUserAccess",
} as const;
