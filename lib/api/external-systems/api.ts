/** External systems data access. Not in openapi.json yet (backend wave AG4); every http call is marked. */
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import { PARTIES } from "@/lib/api/ai-admin/world";
import { byMode } from "@/lib/api/ai-admin/adapter";
import { externalSystemsMock as m } from "./mock";
import type { AgentEndpoint, ExternalLogPage, LogQuery, McpGrant, McpGrantUpdate, PartnerConnect, PartnerConnection } from "./types";

export interface ExternalSystemsApi {
  grants(): Promise<McpGrant[]>;
  updateGrant(id: string, body: McpGrantUpdate, ifMatch?: string): Promise<McpGrant>;
  revokeGrant(id: string, ifMatch?: string): Promise<McpGrant>;
  partners(): Promise<PartnerConnection[]>;
  connectPartner(body: PartnerConnect, idempotencyKey?: string): Promise<PartnerConnection>;
  authorizePartner(id: string): Promise<PartnerConnection>;
  setToolAllowed(id: string, toolName: string, allowed: boolean, ifMatch?: string): Promise<PartnerConnection>;
  disconnectPartner(id: string, ifMatch?: string): Promise<PartnerConnection>;
  endpoints(): Promise<AgentEndpoint[]>;
  verifyEndpoint(id: string, ifMatch?: string): Promise<AgentEndpoint>;
  rejectEndpoint(id: string, reason: string, ifMatch?: string): Promise<AgentEndpoint>;
  logs(q?: LogQuery): Promise<ExternalLogPage>;
  /** Parties that can be connected as partners: forwarders, suppliers, carriers and customs brokers. */
  partnerCandidates(): Promise<PartnerCandidate[]>;
}

export interface PartnerCandidate {
  id: string;
  name: string;
  country: string;
  role: string;
}

export const PARTNER_ROLES = ["forwarder", "supplier", "carrier", "customs_broker"] as const;
/** The contract's party roles that count as partners (PartyRole). */
const CONTRACT_PARTNER_ROLES = ["freight_forwarder", "shipping_line", "customs_broker", "supplier", "trucker"] as const;

const e = encodeURIComponent;
const BASE = "/external-systems";

export const httpExternalSystems: ExternalSystemsApi = {
  // MOCK: GET /external-systems/mcp-grants not in openapi.json
  grants: () => request(`${BASE}/mcp-grants`),
  // MOCK: PATCH /external-systems/mcp-grants/{id} not in openapi.json
  updateGrant: (id, body, ifMatch) => request(`${BASE}/mcp-grants/${e(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: POST /external-systems/mcp-grants/{id}/revoke not in openapi.json
  revokeGrant: (id, ifMatch) => request(`${BASE}/mcp-grants/${e(id)}/revoke`, { method: "POST", ifMatch }),
  // MOCK: GET /external-systems/partners not in openapi.json
  partners: () => request(`${BASE}/partners`),
  // MOCK: POST /external-systems/partners not in openapi.json
  connectPartner: (body, idempotencyKey) => request(`${BASE}/partners`, { method: "POST", body, idempotencyKey }),
  // MOCK: POST /external-systems/partners/{id}/authorize not in openapi.json (OAuth callback lands here)
  authorizePartner: (id) => request(`${BASE}/partners/${e(id)}/authorize`, { method: "POST" }),
  // MOCK: PUT /external-systems/partners/{id}/tools/{name} not in openapi.json
  setToolAllowed: (id, name, allowed, ifMatch) => request(`${BASE}/partners/${e(id)}/tools/${e(name)}`, { method: "PUT", body: { allowed }, ifMatch }),
  // MOCK: POST /external-systems/partners/{id}/disconnect not in openapi.json
  disconnectPartner: (id, ifMatch) => request(`${BASE}/partners/${e(id)}/disconnect`, { method: "POST", ifMatch }),
  // MOCK: GET /external-systems/party-endpoints not in openapi.json
  endpoints: () => request(`${BASE}/party-endpoints`),
  // MOCK: POST /external-systems/party-endpoints/{id}/verify not in openapi.json (step-up session required)
  verifyEndpoint: (id, ifMatch) => request(`${BASE}/party-endpoints/${e(id)}/verify`, { method: "POST", ifMatch }),
  // MOCK: POST /external-systems/party-endpoints/{id}/reject not in openapi.json
  rejectEndpoint: (id, reason, ifMatch) => request(`${BASE}/party-endpoints/${e(id)}/reject`, { method: "POST", body: { reason }, ifMatch }),
  // MOCK: GET /external-systems/logs not in openapi.json
  logs: (q = {}) => request(`${BASE}/logs`, { query: { connector_id: q.connector_id ?? undefined, connector_type: q.connector_type ?? undefined, status: q.status ?? undefined, cursor: q.cursor ?? undefined, limit: q.limit } }),
  partnerCandidates: async () => {
    const page = await callOp("list_parties", { query: { limit: 200 } });
    const items = "items" in page ? page.items : [];
    return items
      .map((p) => ({ id: p.id, name: p.display_name ?? p.legal_name, country: p.country, role: p.roles.find((r) => (CONTRACT_PARTNER_ROLES as readonly string[]).includes(r)) ?? "" }))
      .filter((p) => p.role);
  },
};

export const mockExternalSystems: ExternalSystemsApi = {
  grants: () => m.grants(),
  updateGrant: (id, body, ifMatch) => m.updateGrant(id, body, ifMatch),
  revokeGrant: (id, ifMatch) => m.revokeGrant(id, ifMatch),
  partners: () => m.partners(),
  connectPartner: (body) => m.connectPartner(body),
  authorizePartner: (id) => m.authorizePartner(id),
  setToolAllowed: (id, name, allowed, ifMatch) => m.setToolAllowed(id, name, allowed, ifMatch),
  disconnectPartner: (id, ifMatch) => m.disconnectPartner(id, ifMatch),
  endpoints: () => m.endpoints(),
  verifyEndpoint: (id, ifMatch) => m.verifyEndpoint(id, ifMatch),
  rejectEndpoint: (id, reason, ifMatch) => m.rejectEndpoint(id, reason, ifMatch),
  logs: (q) => m.logs(q),
  partnerCandidates: async () => PARTIES.filter((p) => (PARTNER_ROLES as readonly string[]).includes(p.role)).map((p) => ({ id: p.id, name: p.name, country: p.country, role: p.role })),
};

export const externalSystemsApi: ExternalSystemsApi = byMode({ http: httpExternalSystems, mock: mockExternalSystems });
