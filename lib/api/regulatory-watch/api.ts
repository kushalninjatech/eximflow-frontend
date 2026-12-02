/** Regulatory watch data access. Not in openapi.json yet (backend wave AG6); every http call is marked. */
import { request } from "@/lib/api/core/http";
import { byMode } from "@/lib/api/ai-admin/adapter";
import { regulatoryWatchMock } from "./mock";
import type { ApproveBody, PackChangeProposal, ProposalPage, ProposalQuery, RegSource } from "./types";

export interface RegulatoryWatchApi {
  list(q?: ProposalQuery): Promise<ProposalPage>;
  get(id: string): Promise<PackChangeProposal>;
  approve(id: string, body?: ApproveBody, ifMatch?: string): Promise<PackChangeProposal>;
  reject(id: string, reason: string, ifMatch?: string): Promise<PackChangeProposal>;
  sources(pack?: string | null): Promise<RegSource[]>;
}

const p = (id: string, rest = "") => `/regulatory-watch/proposals/${encodeURIComponent(id)}${rest}`;

export const httpRegulatoryWatch: RegulatoryWatchApi = {
  // MOCK: GET /regulatory-watch/proposals not in openapi.json (ADR 0210 §10; tenant view of pack_change_proposals)
  list: (q = {}) => request("/regulatory-watch/proposals", { query: { pack: q.pack ?? undefined, status: q.status ?? undefined, cursor: q.cursor ?? undefined, limit: q.limit } }),
  // MOCK: GET /regulatory-watch/proposals/{id} not in openapi.json
  get: (id) => request(p(id)),
  // MOCK: POST /regulatory-watch/proposals/{id}/approve not in openapi.json
  approve: (id, body = {}, ifMatch) => request(p(id, "/approve"), { method: "POST", body, ifMatch }),
  // MOCK: POST /regulatory-watch/proposals/{id}/reject not in openapi.json
  reject: (id, reason, ifMatch) => request(p(id, "/reject"), { method: "POST", body: { reason }, ifMatch }),
  // MOCK: GET /regulatory-watch/sources not in openapi.json
  sources: (pack) => request("/regulatory-watch/sources", { query: { pack: pack ?? undefined } }),
};

export const mockRegulatoryWatch: RegulatoryWatchApi = {
  list: (q) => regulatoryWatchMock.list(q),
  get: (id) => regulatoryWatchMock.get(id),
  approve: (id, body, ifMatch) => regulatoryWatchMock.approve(id, body, ifMatch),
  reject: (id, reason, ifMatch) => regulatoryWatchMock.reject(id, reason, ifMatch),
  sources: (pack) => regulatoryWatchMock.sources(pack),
};

export const regulatoryWatchApi: RegulatoryWatchApi = byMode({ http: httpRegulatoryWatch, mock: mockRegulatoryWatch });
