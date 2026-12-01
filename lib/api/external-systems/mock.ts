/**
 * Mock adapter for external systems (not in the contract yet). Rules from ADR 0210 §8:
 * - MCP grants: drafting and outside content build on reading; drafting needs a member who can draft; outside
 *   content is an owner's acknowledged decision; a revoked grant can't change or be revoked again; versions → 412;
 * - partner MCP servers: public https only; only read tools can be allowed (write tools never); a changed schema
 *   disables a tool until a person re-approves; disconnecting with approved outbound work queued → 409;
 * - agent endpoints (A2A): a person verifies, only with a valid signature and a domain matching the party's.
 */
import { createMockStore, mockError, mockNotFound, mockPage, mockResponse } from "@/lib/api/core/mock";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import { ROLE_PERMISSIONS, type Role } from "@/lib/permissions-map";
import { conflict, mockActor, requirePermission, validationError } from "@/lib/api/ai-admin/mock-gates";
import { newUuid } from "@/lib/api/ai-admin/ids";
import { PARTIES } from "@/lib/api/ai-admin/world";
import { discoveredTools, endpointsFixture, grantsFixture, logsFixture, partnersFixture } from "./fixtures";
import { allowBlocker, connectionStatus, normalizeScopes, partnerUrlProblem, scopeProblem, verifyBlocker } from "./logic";
import type { AgentEndpoint, ExternalLogPage, LogQuery, McpGrant, McpGrantUpdate, PartnerConnect, PartnerConnection } from "./types";

const grants = createMockStore<McpGrant>(grantsFixture, { label: "Connection" });
const partners = createMockStore<PartnerConnection>(partnersFixture, { label: "Partner connection" });
const endpoints = createMockStore<AgentEndpoint>(endpointsFixture, { label: "Agent endpoint" });
let logs = logsFixture();

export function resetExternalSystemsMock(): void {
  grants.reset();
  partners.reset();
  endpoints.reset();
  logs = logsFixture();
}

const PARTNER_ROLES = new Set(["forwarder", "supplier", "carrier", "customs_broker"]);

function emit(type: string, id: string): void {
  emitMockStreamEvent({ type, subject_type: "external_system", subject_id: id });
}

function memberCanDraft(role: string): boolean {
  return (ROLE_PERMISSIONS[role as Role] ?? []).includes("trade:write");
}

export const externalSystemsMock = {
  /* ------------------------------------------------ MCP grants */
  async grants(): Promise<McpGrant[]> {
    requirePermission("integrations:manage");
    return mockResponse(grants.list({ sort: (a, b) => Number(a.status === "revoked") - Number(b.status === "revoked") || Date.parse(b.last_used_at ?? b.created_at) - Date.parse(a.last_used_at ?? a.created_at) }));
  },

  async updateGrant(id: string, body: McpGrantUpdate, ifMatch?: string): Promise<McpGrant> {
    requirePermission("integrations:manage");
    const g = grants.get(id);
    if (g.status === "revoked") throw conflict("grant_revoked", "This connection was revoked. The member can connect the client again.");
    const patch: Partial<McpGrant> = {};
    if (body.scopes) {
      const scopes = normalizeScopes(body.scopes);
      const problem = scopeProblem(scopes, { memberCanDraft: memberCanDraft(g.member.role), actorIsOwner: mockActor().role === "owner", acknowledged: !!body.acknowledge_external_content });
      if (problem === "needs_read") throw validationError({ scopes: "Drafting and outside content need read access too." });
      if (problem === "member_cannot_draft") throw validationError({ scopes: `${g.member.name}'s role can't draft, so their client can't either.` });
      if (problem === "owner_only") throw mockError(403, "Only an owner can let a client read outside content.", { code: "forbidden" }, "Forbidden");
      if (problem === "acknowledge") throw validationError({ acknowledge_external_content: "Confirm you understand this client will see emails and documents from outside the company." });
      patch.scopes = scopes;
    }
    if (body.rate_limit_per_minute !== undefined) {
      if (!Number.isInteger(body.rate_limit_per_minute) || body.rate_limit_per_minute < 1 || body.rate_limit_per_minute > 600) throw validationError({ rate_limit_per_minute: "Use a whole number from 1 to 600." });
      patch.rate_limit_per_minute = body.rate_limit_per_minute;
    }
    const next = grants.update(id, patch, ifMatch);
    emit("external_system.grant_updated", id);
    return mockResponse(next);
  },

  async revokeGrant(id: string, ifMatch?: string): Promise<McpGrant> {
    requirePermission("integrations:manage");
    const g = grants.get(id);
    if (g.status === "revoked") throw conflict("already_revoked", "This connection is already revoked.");
    const next = grants.update(id, { status: "revoked", revoked_at: new Date().toISOString() }, ifMatch);
    emit("external_system.grant_revoked", id);
    return mockResponse(next);
  },

  /* ------------------------------------------------ partner MCP servers */
  async partners(): Promise<PartnerConnection[]> {
    requirePermission("integrations:manage");
    return mockResponse(partners.list({ sort: (a, b) => a.party.name.localeCompare(b.party.name) }));
  },

  async connectPartner(body: PartnerConnect): Promise<PartnerConnection> {
    requirePermission("integrations:manage");
    const party = PARTIES.find((p) => p.id === body.party_id);
    const errs: Record<string, string> = {};
    if (!party) errs.party_id = "Choose a forwarder, supplier, carrier or customs broker.";
    else if (!PARTNER_ROLES.has(party.role)) errs.party_id = "Partner connections are for forwarders, suppliers, carriers and customs brokers.";
    const urlProblem = partnerUrlProblem(body.server_url ?? "");
    if (urlProblem === "invalid") errs.server_url = "Enter the server's full address.";
    if (urlProblem === "https") errs.server_url = "The address must start with https://.";
    if (urlProblem === "private") errs.server_url = "Use the partner's public address.";
    if (Object.keys(errs).length) throw validationError(errs);
    if (partners.list().some((c) => c.party.id === party!.id)) throw conflict("already_connected", `${party!.name} is already connected.`);
    const now = new Date().toISOString();
    const c = partners.create({
      id: newUuid(),
      party: { id: party!.id, name: party!.name, country: party!.country, role: party!.role },
      server_url: body.server_url.trim(),
      status: "pending_auth",
      tools: [],
      connected_at: now,
      last_sync_at: null,
      last_error: null,
      pending_outbox: 0,
      updated_at: now,
      archived_at: null,
    });
    emit("external_system.partner_connected", c.id);
    return mockResponse(c);
  },

  /** The partner's OAuth consent came back: discover its tools (none allowed until a person allows them). */
  async authorizePartner(id: string): Promise<PartnerConnection> {
    requirePermission("integrations:manage");
    const c = partners.get(id);
    if (c.status !== "pending_auth") throw conflict("already_authorized", "This partner is already authorised.");
    const next = partners.update(id, { status: "active", tools: discoveredTools(), last_sync_at: new Date().toISOString() });
    emit("external_system.partner_updated", id);
    return mockResponse(next);
  },

  async setToolAllowed(id: string, toolName: string, allowed: boolean, ifMatch?: string): Promise<PartnerConnection> {
    requirePermission("integrations:manage");
    const c = partners.get(id);
    const t = c.tools.find((x) => x.name === toolName);
    if (!t) throw mockNotFound("Tool");
    if (allowed && allowBlocker(t)) throw conflict("write_tool_never", "Write tools from partners are never called by AI.");
    const tools = c.tools.map((x) => (x.name === toolName ? { ...x, allowed, approved_hash: allowed ? x.schema_hash : x.approved_hash } : x));
    const next = partners.update(id, { tools, status: connectionStatus({ tools, status: c.status }) }, ifMatch);
    emit("external_system.partner_updated", id);
    return mockResponse(next);
  },

  async disconnectPartner(id: string, ifMatch?: string): Promise<PartnerConnection> {
    requirePermission("integrations:manage");
    const c = partners.get(id);
    if (c.pending_outbox > 0) {
      throw mockError(409, "Approved messages are still queued for this partner.", { code: "has_dependents", dependents: [{ subject_type: "outbox_item", label: "Queued messages", count: c.pending_outbox, refs: [] }] }, "Still in use");
    }
    const next = partners.update(id, { status: "disabled", tools: c.tools.map((t) => ({ ...t, allowed: false })) }, ifMatch);
    emit("external_system.partner_disconnected", id);
    return mockResponse(next);
  },

  /* ------------------------------------------------ agent endpoints (A2A) */
  async endpoints(): Promise<AgentEndpoint[]> {
    requirePermission("integrations:manage");
    return mockResponse(endpoints.list({ sort: (a, b) => a.party.name.localeCompare(b.party.name) }));
  },

  async verifyEndpoint(id: string, ifMatch?: string): Promise<AgentEndpoint> {
    requirePermission("integrations:manage");
    const e = endpoints.get(id);
    const blocker = verifyBlocker(e, true);
    if (blocker === "already_verified") throw conflict(blocker, "This endpoint is already verified.");
    if (blocker === "signature_invalid") throw conflict(blocker, "The agent card's signature doesn't check out.");
    if (blocker === "domain_mismatch") throw conflict(blocker, `The card is served from ${e.card_domain}, not ${e.party.domain}.`);
    const actor = mockActor();
    const next = endpoints.update(id, { status: "verified", verified_by: { id: actor.userId, name: actor.name }, verified_at: new Date().toISOString(), reject_reason: null }, ifMatch);
    emit("external_system.endpoint_verified", id);
    return mockResponse(next);
  },

  async rejectEndpoint(id: string, reason: string, ifMatch?: string): Promise<AgentEndpoint> {
    requirePermission("integrations:manage");
    if (!reason.trim()) throw validationError({ reason: "Say why, so the party can fix it." });
    const next = endpoints.update(id, { status: "rejected", reject_reason: reason.trim(), verified_by: null, verified_at: null }, ifMatch);
    emit("external_system.endpoint_rejected", id);
    return mockResponse(next);
  },

  /* ------------------------------------------------ log */
  async logs(q: LogQuery = {}): Promise<ExternalLogPage> {
    requirePermission("integrations:manage");
    const items = logs.filter((l) => (!q.connector_id || l.connector_id === q.connector_id) && (!q.connector_type || l.connector_type === q.connector_type) && (!q.status || l.status === q.status));
    return mockResponse(mockPage(items, { cursor: q.cursor, limit: q.limit }));
  },
};
