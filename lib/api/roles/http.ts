import { request } from "@/lib/api/core/http";
import { api } from "@/lib/api/core/typed";
import type { CustomRole, RolesApi } from "./api";

export const rolesHttp: RolesApi = {
  list: () => api.get("/roles"),
  // MOCK: GET /roles/custom not in openapi.json (custom roles are P1, API_PLAN §2)
  customRoles: () => request<CustomRole[]>("/roles/custom"),
  // MOCK: POST /roles not in openapi.json
  createCustomRole: (body) => request<CustomRole>("/roles", { method: "POST", body }),
  // MOCK: PATCH /roles/{id} not in openapi.json
  updateCustomRole: (id, body, ifMatch) => request<CustomRole>(`/roles/${encodeURIComponent(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: DELETE /roles/{id} not in openapi.json
  archiveCustomRole: async (id, ifMatch) => {
    await request<void>(`/roles/${encodeURIComponent(id)}`, { method: "DELETE", ifMatch });
  },
};
