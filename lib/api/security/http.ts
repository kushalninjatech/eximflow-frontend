import { request } from "@/lib/api/core/http";
import type { SecurityApi, SecurityPolicy, SessionInfo } from "./api";

export const securityHttp: SecurityApi = {
  // MOCK: GET /workspace/security not in openapi.json (API_PLAN §2: SET-15 has no API yet)
  policy: () => request<SecurityPolicy>("/workspace/security"),
  // MOCK: PUT /workspace/security not in openapi.json
  savePolicy: (body, ifMatch) => request<SecurityPolicy>("/workspace/security", { method: "PUT", body, ifMatch }),
  // MOCK: GET /me/sessions not in openapi.json (Clerk's session list is the real source)
  sessions: () => request<SessionInfo[]>("/me/sessions"),
  // MOCK: DELETE /me/sessions/{id} not in openapi.json (Clerk revokes sessions)
  revokeSession: async (id) => {
    await request<void>(`/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};
