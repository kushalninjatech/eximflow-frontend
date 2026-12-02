/**
 * External systems (backend ADR 0210 §8, wave AG4): customers' own AI clients connecting to EximFlow's MCP server
 * (grants with scopes), partners' MCP servers EximFlow reads from (allow-listed read tools pinned by schema hash),
 * buyer/supplier agent endpoints (A2A, verified by a person), and the call log. Not in openapi.json yet.
 * // MOCK: /external-systems/* not in openapi.json
 */

export type McpScope = "mcp:read" | "mcp:draft" | "mcp:read_external_content";

export interface McpGrant {
  id: string;
  version: number;
  /** The AI client the member connected ("Claude Desktop", "Internal ops assistant"). */
  client_name: string;
  client_id: string;
  member: { id: string; name: string; role: string };
  scopes: McpScope[];
  status: "active" | "revoked";
  rate_limit_per_minute: number;
  calls_30d: number;
  created_at: string;
  updated_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  archived_at?: string | null;
}

export interface McpGrantUpdate {
  scopes?: McpScope[];
  rate_limit_per_minute?: number;
  /** Required to add `mcp:read_external_content`: taint can't be enforced inside someone else's client. */
  acknowledge_external_content?: boolean;
}

export type PartnerToolState = "approved" | "changed" | "not_allowed" | "write_never";

export interface PartnerTool {
  name: string;
  description: string;
  /** Only read tools can ever be allowed; models never call a partner's write tools. */
  kind: "read" | "write";
  allowed: boolean;
  /** Hash of the tool's current input schema, and the hash a person approved. A mismatch disables the tool. */
  schema_hash: string;
  approved_hash: string | null;
}

export interface PartnerConnection {
  id: string;
  version: number;
  party: { id: string; name: string; country: string; role: string };
  server_url: string;
  status: "pending_auth" | "active" | "needs_review" | "disabled" | "error";
  tools: PartnerTool[];
  connected_at: string;
  last_sync_at: string | null;
  last_error: string | null;
  /** Approved outbound work queued for this partner (blocks disconnecting). */
  pending_outbox: number;
  updated_at: string;
  archived_at?: string | null;
}

export interface PartnerConnect {
  party_id: string;
  server_url: string;
}

export type A2ASkill = "request_quotation" | "shipment_status" | "document_request";

export interface AgentEndpoint {
  id: string;
  version: number;
  party: { id: string; name: string; country: string; domain: string };
  card_url: string;
  card_domain: string;
  /** The agent card's JWS signature checked against the published keys. */
  signature_valid: boolean;
  status: "unverified" | "verified" | "rejected";
  accepted_skills: A2ASkill[];
  verified_by: { id: string; name: string } | null;
  verified_at: string | null;
  reject_reason: string | null;
  last_task_at: string | null;
  tasks_30d: number;
  updated_at: string;
  archived_at?: string | null;
}

export type ConnectorType = "mcp_grant" | "partner" | "a2a";
export type LogStatus = "ok" | "denied" | "error" | "rate_limited" | "blocked";

export interface ExternalLogEntry {
  id: string;
  at: string;
  connector_type: ConnectorType;
  connector_id: string;
  connector_label: string;
  direction: "in" | "out";
  /** The tool or skill called. */
  operation: string;
  status: LogStatus;
  duration_ms: number;
  detail: string | null;
}

export interface ExternalLogPage {
  items: ExternalLogEntry[];
  next_cursor: string | null;
}

export interface LogQuery {
  connector_id?: string | null;
  connector_type?: ConnectorType | null;
  status?: LogStatus | null;
  cursor?: string | null;
  limit?: number;
}
