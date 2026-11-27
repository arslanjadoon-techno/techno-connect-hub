import { HttpClient, type ApiEnvelope } from "@/services/http";
import { RECON_API_BASE_URL, RECON_API_PATHS } from "@/lib/config";
import type {
  ReconFileType,
  ReconMapping,
  ReconMappingRequest,
  ReconMappingType,
  ReconUploadResult,
} from "./types";

export class ReconAdminService {
  private readonly http = new HttpClient(RECON_API_BASE_URL);

  async getRecords(path: string, fromDate: string, toDate: string): Promise<Record<string, unknown>[]> {
    const response = await this.http.get<Record<string, unknown>[]>(path, { fromDate, toDate });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getFileTypes(): Promise<ReconFileType[]> {
    const response = await this.http.get<ReconFileType[]>(RECON_API_PATHS.getFileTypes);
    return Array.isArray(response.data) ? response.data : [];
  }

  async uploadFile(file: File, fileType: number, businessDate?: string): Promise<ApiEnvelope<ReconUploadResult>> {
    const formData = new FormData();
    formData.append("File", file);
    formData.append("FileType", String(fileType));
    if (businessDate) formData.append("BusinessDate", businessDate);

    const headers: Record<string, string> = {};
    const token = this.http.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["token"] = token;
    }

    const res = await fetch(`${RECON_API_BASE_URL}${RECON_API_PATHS.uploadFile}`, {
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
}

export const reconAdminService = new ReconAdminService();
