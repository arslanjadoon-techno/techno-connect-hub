/**
 * Scheduling Portal Service - calls TechnoComm.Controllers.ScheduleController.
 * The caller's user / scope is always resolved server-side from the JWT.
 */
import { http, type ApiEnvelope } from "../../http";
import type {
  ScheduleAccess,
  ScheduleMarket,
  SchedulePage,
  ScheduleQuery,
  ScheduleRow,
  ScheduleUploadResult,
} from "./types";

const BASE = "/api/schedule";

export class SchedulingService {
  getAccess() {
    return http.get<ScheduleAccess>(`${BASE}/access`);
  }

  getMySchedule(from: string, to: string) {
    return http.get<ScheduleRow>(`${BASE}/my`, { from, to });
  }

  /** Paged by employee; always date-bounded. */
  getSchedule(query: ScheduleQuery) {
    return http.get<SchedulePage>(BASE, { ...query, unlinked: query.unlinked || undefined });
  }

  getMarkets() {
    return http.get<ScheduleMarket[]>(`${BASE}/markets`);
  }

  async upload(file: File): Promise<ApiEnvelope<ScheduleUploadResult>> {
    const form = new FormData();
    form.append("file", file);

    const headers: Record<string, string> = {};
    const token = http.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["token"] = token;
    }

    const res = await fetch(`${http.baseUrl}${BASE}/upload`, { method: "POST", headers, body: form });
    let json: ApiEnvelope<ScheduleUploadResult>;
    try {
      json = await res.json();
    } catch {
      throw new Error(`Network error (${res.status})`);
    }
    if (!res.ok || !json.success) throw new Error(json?.message || `Upload failed (${res.status})`);
    return json;
  }
}

export const schedulingService = new SchedulingService();
