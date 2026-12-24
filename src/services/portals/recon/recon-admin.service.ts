import { HttpClient, type ApiEnvelope } from "@/services/http";
import { RECON_API_BASE_URL, RECON_API_PATHS } from "@/lib/config";
import type {
  ReconAccessItem,
  ReconAccessTypes,
  ReconUserAccess,
  ReconUser,
  ReconAdjustmentDetail,
  ReconAdjustmentDetailRequest,
  ReconDashboard,
  ReconFileType,
  ReconLock,
  ReconManualVerify,
  ReconBankDeposit,
  ReconManualAdjustment,
  ReconManualAdjustmentRequest,
  ReconManualEntry,
  ReconManualEntryRequest,
  ReconMapping,
  ReconMappingRequest,
  ReconMappingType,
  ReconSetting,
  ReconUploadResult,
} from "./types";

export class ReconAdminService {
  private readonly http = new HttpClient(RECON_API_BASE_URL);

  async getRecords(path: string, fromDate: string, toDate: string): Promise<Record<string, unknown>[]> {
    const response = await this.http.get<Record<string, unknown>[]>(path, { fromDate, toDate });
    return Array.isArray(response.data) ? response.data : [];
  }

  async saveReconAdjustment(request: { storeCode: string; salesDate: string; checks: number | null; adjustments: number | null; remarks: string | null; comment: string | null; [bankField: string]: string | number | null }): Promise<void> {
    await this.http.post(RECON_API_PATHS.saveReconAdjustment, request);
  }

  async getReconManualAdjustments(type: "Cash" | "Card", fromDate: string, toDate: string): Promise<ReconManualAdjustment[]> {
    const response = await this.http.get<ReconManualAdjustment[]>(RECON_API_PATHS.getReconManualAdjustments, { type, fromDate, toDate });
    return Array.isArray(response.data) ? response.data : [];
  }

  async saveReconManualAdjustment(request: ReconManualAdjustmentRequest): Promise<ReconManualAdjustment> {
    const response = await this.http.post<ReconManualAdjustment>(RECON_API_PATHS.saveReconManualAdjustment, request);
    return response.data;
  }

  async getAdjustmentTypes(): Promise<ReconMappingType[]> {
    const response = await this.http.get<ReconMappingType[]>(RECON_API_PATHS.getAdjustmentTypes);
    return Array.isArray(response.data) ? response.data : [];
  }

  async addAdjustmentType(name: string, fieldTypeId: number): Promise<ReconMappingType> {
    const response = await this.http.post<ReconMappingType>(RECON_API_PATHS.addAdjustmentType, { name, fieldTypeId });
    return response.data;
  }

  async updateAdjustmentType(id: number, name: string): Promise<ReconMappingType> {
    const response = await this.http.put<ReconMappingType>(`${RECON_API_PATHS.updateAdjustmentType}/${id}`, { name });
    return response.data;
  }

  async deleteAdjustmentType(id: number): Promise<void> {
    await this.http.delete(`${RECON_API_PATHS.deleteAdjustmentType}/${id}`);
  }

  async getReconAdjustmentDetails(reconType: "Cash" | "Card", fromDate: string, toDate: string): Promise<ReconAdjustmentDetail[]> {
    const response = await this.http.get<ReconAdjustmentDetail[]>(RECON_API_PATHS.getReconAdjustmentDetails, { reconType, fromDate, toDate });
    return Array.isArray(response.data) ? response.data : [];
  }

  async saveReconAdjustmentDetails(request: ReconAdjustmentDetailRequest): Promise<string> {
    const response = await this.http.post<ReconAdjustmentDetail[]>(RECON_API_PATHS.saveReconAdjustmentDetails, request);
    return response.message;
  }

  async getFileTypes(): Promise<ReconFileType[]> {
    const response = await this.http.get<ReconFileType[]>(RECON_API_PATHS.getFileTypes);
    return Array.isArray(response.data) ? response.data : [];
  }

  async uploadFile(file: File, fileType: number): Promise<ApiEnvelope<ReconUploadResult>> {
    const formData = new FormData();
    formData.append("File", file);
    formData.append("FileType", String(fileType));
    return this.postForm(RECON_API_PATHS.uploadFile, formData);
  }

  async countFileData(fileType: number, fromDate: string, toDate: string): Promise<number> {
    const response = await this.http.get<number>(RECON_API_PATHS.countFileData, { fileType, fromDate, toDate });
    return Number(response.data) || 0;
  }

  async deleteFileData(fileType: number, fromDate: string, toDate: string): Promise<string> {
    const response = await this.http.delete<number>(`${RECON_API_PATHS.deleteFileData}?${new URLSearchParams({ fileType: String(fileType), fromDate, toDate })}`);
    return response.message;
  }

  async saveReconBankDisregard(bankIds: number[]): Promise<string> {
    const response = await this.http.post<null>(RECON_API_PATHS.saveReconBankDisregard, bankIds);
    return response.message;
  }

  async updateFileData(fileType: number, keys: string[], values: Record<string, string>): Promise<string> {
    const response = await this.http.put<number>(RECON_API_PATHS.updateFileData, { fileType, keys, values });
    return response.message;
  }

  async uploadMappings(file: File, mappingTypeId: number): Promise<ApiEnvelope<ReconUploadResult>> {
    const formData = new FormData();
    formData.append("File", file);
    formData.append("MappingTypeId", String(mappingTypeId));
    return this.postForm(RECON_API_PATHS.uploadMappings, formData);
  }

  async uploadManualEntries(file: File, entryType: number): Promise<ApiEnvelope<ReconUploadResult>> {
    const formData = new FormData();
    formData.append("File", file);
    formData.append("EntryType", String(entryType));
    return this.postForm(RECON_API_PATHS.uploadManualEntries, formData);
  }

  async getManualEntryTypes(): Promise<ReconMappingType[]> {
    const response = await this.http.get<ReconMappingType[]>(RECON_API_PATHS.getManualEntryTypes);
    return Array.isArray(response.data) ? response.data : [];
  }

  async getManualEntries(entryType: number, fromDate: string, toDate: string): Promise<ReconManualEntry[]> {
    const response = await this.http.get<ReconManualEntry[]>(RECON_API_PATHS.getManualEntries, { entryType, fromDate, toDate });
    return Array.isArray(response.data) ? response.data : [];
  }

  async addManualEntry(request: ReconManualEntryRequest): Promise<ReconManualEntry> {
    const response = await this.http.post<ReconManualEntry>(RECON_API_PATHS.addManualEntry, request);
    return response.data;
  }

  async updateManualEntry(id: number, request: ReconManualEntryRequest): Promise<ReconManualEntry> {
    const response = await this.http.put<ReconManualEntry>(`${RECON_API_PATHS.updateManualEntry}/${id}`, request);
    return response.data;
  }

  async deleteManualEntry(id: number): Promise<void> {
    await this.http.delete(`${RECON_API_PATHS.deleteManualEntry}/${id}`);
  }

  async uploadManualEntryAttachments(id: number, files: File[]): Promise<void> {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    await this.postForm(`${RECON_API_PATHS.uploadManualEntryAttachments}/${id}`, formData);
  }

  async deleteManualEntryAttachment(id: number, key: string): Promise<void> {
    await this.http.delete(`${RECON_API_PATHS.deleteManualEntryAttachment}/${id}?${new URLSearchParams({ key })}`);
  }

  async getManualEntryAttachmentUrl(id: number, key: string): Promise<string> {
    const response = await this.http.get<string>(`${RECON_API_PATHS.getManualEntryAttachmentUrl}/${id}`, { key });
    return String(response.data ?? "");
  }

  async deleteManualEntries(ids: number[]): Promise<void> {
    await this.http.post(RECON_API_PATHS.deleteManualEntries, ids);
  }

  private async postForm(path: string, formData: FormData): Promise<ApiEnvelope<ReconUploadResult>> {
    const headers: Record<string, string> = {};
    const token = this.http.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["token"] = token;
    }

    const res = await fetch(`${RECON_API_BASE_URL}${path}`, {
      method: "POST",
      headers,
      body: formData,
    });

    let json: ApiEnvelope<ReconUploadResult>;
    try {
      json = await res.json();
    } catch {
      throw new Error(`Network error (${res.status})`);
    }
    if (!res.ok || !json.success) throw new Error(json?.message || `Upload failed (${res.status})`);
    return json;
  }

  async getMappingTypes(): Promise<ReconMappingType[]> {
    const response = await this.http.get<ReconMappingType[]>(RECON_API_PATHS.getMappingTypes);
    return Array.isArray(response.data) ? response.data : [];
  }

  async getReconDashboard(type: "Cash" | "Card", fromDate: string, toDate: string, market?: string, storeCode?: string, stores?: string): Promise<ReconDashboard> {
    const response = await this.http.get<ReconDashboard>(RECON_API_PATHS.getReconDashboard, { type, fromDate, toDate, ...(market ? { market } : {}), ...(storeCode ? { storeCode } : {}), ...(stores ? { stores } : {}) });
    return response.data;
  }

  async getReconSettings(): Promise<ReconSetting[]> {
    const response = await this.http.get<ReconSetting[]>(RECON_API_PATHS.getReconSettings);
    return Array.isArray(response.data) ? response.data : [];
  }

  async saveReconSetting(id: number, value: number): Promise<ReconSetting> {
    const response = await this.http.post<ReconSetting>(RECON_API_PATHS.saveReconSetting, { id, value });
    return response.data as ReconSetting;
  }

  async getReconLocks(): Promise<ReconLock[]> {
    const response = await this.http.get<ReconLock[]>(RECON_API_PATHS.getReconLocks);
    return Array.isArray(response.data) ? response.data : [];
  }

  async saveReconLock(request: ReconLock): Promise<ReconLock> {
    const response = await this.http.post<ReconLock>(RECON_API_PATHS.saveReconLock, request);
    return response.data as ReconLock;
  }

  async getReconManualVerifyMatch(fileTypeId: number, recordKey: string, days: number): Promise<ReconManualVerify[]> {
    const response = await this.http.get<ReconManualVerify[]>(RECON_API_PATHS.getReconManualVerifyMatch, { fileTypeId, recordKey, days });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getReconVerifyBankDeposits(fileTypeId: number, recordKey: string, days: number): Promise<ReconBankDeposit[]> {
    const response = await this.http.get<ReconBankDeposit[]>(RECON_API_PATHS.getReconVerifyBankDeposits, { fileTypeId, recordKey, days });
    return response.data ?? [];
  }

  async saveReconManualVerify(fileTypeId: number, recordKey: string, days: number, remarks: string, isVerified: boolean, links: ReconManualVerify[] = [], bankIds: number[] = [], amount: number | null = null): Promise<string> {
    const response = await this.http.post<null>(RECON_API_PATHS.saveReconManualVerify, { fileTypeId, recordKey, days, remarks, isVerified, links, bankIds, amount });
    return response.message;
  }

  async getLatestSalesDate(): Promise<string | null> {
    const response = await this.http.get<string | null>(RECON_API_PATHS.getLatestSalesDate);
    return response.data ? String(response.data).slice(0, 10) : null;
  }

  async getMappings(mappingTypeId: number): Promise<ReconMapping[]> {
    const response = await this.http.get<ReconMapping[]>(RECON_API_PATHS.getMappings, { mappingTypeId });
    return Array.isArray(response.data) ? response.data : [];
  }

  async addMapping(request: ReconMappingRequest): Promise<ReconMapping> {
    const response = await this.http.post<ReconMapping>(RECON_API_PATHS.addMapping, request);
    return response.data;
  }

  async updateMapping(id: number, request: ReconMappingRequest): Promise<ReconMapping> {
    const response = await this.http.put<ReconMapping>(`${RECON_API_PATHS.updateMapping}/${id}`, request);
    return response.data;
  }

  async deleteMapping(id: number): Promise<void> {
    await this.http.delete(`${RECON_API_PATHS.deleteMapping}/${id}`);
  }

  async deleteMappings(ids: number[]): Promise<void> {
    await this.http.post(RECON_API_PATHS.deleteMappings, ids);
  }

  async getCurrentReconUserAccess(): Promise<ReconUserAccess> {
    const response = await this.http.get<ReconUserAccess>(RECON_API_PATHS.getCurrentReconUserAccess);
    return response.data;
  }

  async getReconAccessTypes(): Promise<ReconAccessTypes> {
    const response = await this.http.get<ReconAccessTypes>(RECON_API_PATHS.getReconAccessTypes);
    return response.data;
  }

  async getReconUsers(): Promise<ReconUser[]> {
    const response = await this.http.get<ReconUser[]>(RECON_API_PATHS.getReconUsers);
    return Array.isArray(response.data) ? response.data : [];
  }

  async getReconUserAccessByUserId(userId: number): Promise<ReconUserAccess> {
    const response = await this.http.get<ReconUserAccess>(RECON_API_PATHS.getReconUserAccessByUserId, { userId });
    return response.data;
  }

  async saveUserAccess(userId: number, access: ReconAccessItem[]): Promise<string> {
    const response = await this.http.post(RECON_API_PATHS.saveUserAccess, { userId, access });
    return response.message;
  }
}

export const reconAdminService = new ReconAdminService();
