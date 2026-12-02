/** Pure logic for external systems: scope rules, partner tool states, agent-card checks, URL safety, log summaries. */
import type { AgentEndpoint, ExternalLogEntry, LogStatus, McpScope, PartnerConnection, PartnerTool, PartnerToolState } from "./types";

export const MCP_SCOPES: readonly McpScope[] = ["mcp:read", "mcp:draft", "mcp:read_external_content"];

/** Scopes in a stable order, without duplicates. */
export function normalizeScopes(scopes: readonly McpScope[]): McpScope[] {
  return MCP_SCOPES.filter((s) => scopes.includes(s));
}

/**
 * Why a scope set is refused (catalogue keys `purser.external.scope.<key>`), or null:
 * drafting and outside content both build on reading; drafting needs a member who can draft; outside content is
 * an owner's decision, acknowledged, because taint can't be enforced in someone else's client (ADR 0210 §8).
 */
export function scopeProblem(scopes: readonly McpScope[], ctx: { memberCanDraft: boolean; actorIsOwner: boolean; acknowledged: boolean }): "needs_read" | "member_cannot_draft" | "owner_only" | "acknowledge" | null {
  const s = new Set(scopes);
  if ((s.has("mcp:draft") || s.has("mcp:read_external_content")) && !s.has("mcp:read")) return "needs_read";
  if (s.has("mcp:draft") && !ctx.memberCanDraft) return "member_cannot_draft";
  if (s.has("mcp:read_external_content")) {
    if (!ctx.actorIsOwner) return "owner_only";
    if (!ctx.acknowledged) return "acknowledge";
  }
  return null;
}

export function toolState(t: Pick<PartnerTool, "kind" | "allowed" | "schema_hash" | "approved_hash">): PartnerToolState {
  if (t.kind === "write") return "write_never";
  if (!t.allowed) return "not_allowed";
  return t.approved_hash === t.schema_hash ? "approved" : "changed";
}

/** Tools a model's readers may call right now: allowed read tools whose schema is the one a person approved. */
export function callableTools(c: Pick<PartnerConnection, "tools" | "status">): string[] {
  if (c.status !== "active" && c.status !== "needs_review") return [];
  return c.tools.filter((t) => toolState(t) === "approved").map((t) => t.name);
}

/** The connection status that follows from its tools (an allowed tool with a changed schema needs review). */
export function connectionStatus(c: Pick<PartnerConnection, "tools" | "status">): PartnerConnection["status"] {
  if (c.status === "pending_auth" || c.status === "disabled" || c.status === "error") return c.status;
  return c.tools.some((t) => toolState(t) === "changed") ? "needs_review" : "active";
}

/** Why a tool can't be allowed (409 `write_tool_never`), or null. */
export function allowBlocker(t: Pick<PartnerTool, "kind">): "write_tool_never" | null {
  return t.kind === "write" ? "write_tool_never" : null;
}

/** The card's domain must be the party's domain or a subdomain of it. */
export function domainMatches(cardDomain: string, partyDomain: string): boolean {
  const a = cardDomain.toLowerCase().replace(/\.$/, "");
  const b = partyDomain.toLowerCase().replace(/\.$/, "");
  return a === b || a.endsWith(`.${b}`);
}

/** Why an agent endpoint can't be verified, or null. Verification is always a person's act (never automatic). */
export function verifyBlocker(e: Pick<AgentEndpoint, "status" | "signature_valid" | "card_domain" | "party">, canManage: boolean): "no_permission" | "already_verified" | "signature_invalid" | "domain_mismatch" | null {
  if (!canManage) return "no_permission";
  if (e.status === "verified") return "already_verified";
  if (!e.signature_valid) return "signature_invalid";
  if (!domainMatches(e.card_domain, e.party.domain)) return "domain_mismatch";
  return null;
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[?::1\]?)|\.(internal|local|localhost)$/i;

/** A partner server URL must be public https (the backend's SSRF guard refuses the rest). */
export function partnerUrlProblem(url: string): "invalid" | "https" | "private" | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return "invalid";
  }
  if (u.protocol !== "https:") return "https";
  if (PRIVATE_HOST.test(u.hostname)) return "private";
  return null;
}

/** Counts by status and the share that failed (error + rate limited), one decimal. */
export function summarizeLogs(entries: readonly Pick<ExternalLogEntry, "status" | "duration_ms">[]) {
  const counts: Record<LogStatus, number> = { ok: 0, denied: 0, error: 0, rate_limited: 0, blocked: 0 };
  for (const e of entries) counts[e.status] += 1;
  const failed = counts.error + counts.rate_limited;
  const failedPct = entries.length ? (Math.round((failed / entries.length) * 1000) / 10).toFixed(1) : "0.0";
  const sorted = entries.map((e) => e.duration_ms).sort((a, b) => a - b);
  const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] : null;
  return { total: entries.length, counts, failedPct, p95Ms: p95 };
}
