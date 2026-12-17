import { http, HttpClient } from "../http";
import { USER_API_PATHS, USER_MANAGEMENT_API_BASE_URL } from "@/lib/config";
import type { BackendUser, AddUserPayload } from "@/lib/api/client";

export interface ExportUsersParams {
  department?: string;
  portal?: string;
  search?: string;
  pageSize?: number;
}

export class UsersService {
  private readonly http = new HttpClient(USER_MANAGEMENT_API_BASE_URL);
  getAll(params?: { page?: number; size?: number; department?: string; portal?: string }) {
    return this.http.get<BackendUser[]>(USER_API_PATHS.getAll, params);
  }
  search(params: string | { search: string; department?: string }) {
    if (typeof params === "string") {
      return this.http.get<BackendUser[]>(USER_API_PATHS.search, { search: params });
    }
    const queryParams: Record<string, string> = { search: params.search };
    if (params.department && params.department !== "all") {
      queryParams.department = params.department;
    }
    return this.http.get<BackendUser[]>(USER_API_PATHS.search, queryParams);
  }

  /**
   * Fetch all users matching the active search/department/portal filters across all pages.
   */
  async getAllForExport(params: ExportUsersParams = {}): Promise<BackendUser[]> {
    const trimmedSearch = params.search?.trim() || "";
    const department =
      params.department && params.department !== "all" ? params.department : undefined;
    const portal = params.portal && params.portal !== "all" ? params.portal : undefined;

    if (trimmedSearch) {
      const res = await this.search({ search: trimmedSearch, department });
      const rows = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? (res as unknown as BackendUser[])
          : [];

      if (portal) {
        const normPortal = portal.toLowerCase().trim();
        return rows.filter((u: any) => {
          const assigned = Array.isArray(u.assignedPortals) ? u.assignedPortals : [];
          const access = Array.isArray(u.portalAccess) ? u.portalAccess : [];
          return (
            assigned.some((p: string) => String(p).toLowerCase().trim() === normPortal) ||
            access.some(
              (p: any) =>
                String(p?.portalName || "")
                  .toLowerCase()
                  .trim() === normPortal,
            )
          );
        });
      }

      return rows;
    }

    const pageSize = params.pageSize ?? 100;
    const firstRes = await this.getAll({
      page: 0,
      size: pageSize,
      department,
      portal,
    });
    const firstData = Array.isArray(firstRes?.data) ? firstRes.data : [];
    if (firstData.length === 0) {
      return [];
    }

    const pagination = firstRes?.pagination;
    const totalRecords = Number(pagination?.totalRecords ?? 0);
    const rawTotalPages = Number(pagination?.totalPages ?? 0);

    let totalPages = 1;
    if (rawTotalPages > 1) {
      totalPages = rawTotalPages;
    } else if (totalRecords > firstData.length) {
      totalPages = Math.ceil(totalRecords / firstData.length);
    }

    if (totalPages <= 1) {
      return firstData;
    }

    const allUsers: BackendUser[] = [...firstData];
    const seenIds = new Set<number | string>(firstData.map((u) => u.id));
    const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 1);
    const batchSize = 4;

    for (let i = 0; i < remainingPages.length; i += batchSize) {
      const batch = remainingPages.slice(i, i + batchSize);
      const responses = await Promise.all(
        batch.map((pageNum) =>
          this.getAll({
            page: pageNum,
            size: pageSize,
            department,
            portal,
          }),
        ),
      );

      let reachedEnd = false;
      for (const res of responses) {
        const pageRows = Array.isArray(res?.data) ? res.data : [];
        if (pageRows.length === 0) {
          reachedEnd = true;
          continue;
        }
        for (const user of pageRows) {
          if (!seenIds.has(user.id)) {
            seenIds.add(user.id);
            allUsers.push(user);
          }
        }
      }

      if (reachedEnd) {
        break;
      }
    }

    return allUsers;
  }

  get(id: string | number) {
    return this.http.get<BackendUser>(USER_API_PATHS.user(id));
  }
  add(payload: AddUserPayload) {
    return this.http.post<BackendUser>(USER_API_PATHS.addUser, payload);
  }
  update(payload: Partial<AddUserPayload> & { id: number } & Record<string, any>) {
    return this.http.put<BackendUser>(USER_API_PATHS.updateUser, payload);
  }
  delete(id: number | string | { id: number | string }) {
    const numericId = typeof id === "object" && id !== null ? (id as any).id : Number(id);
    return http.delete<null>(USER_API_PATHS.deleteUser, { id: numericId });
  }
}

export const usersService = new UsersService();
