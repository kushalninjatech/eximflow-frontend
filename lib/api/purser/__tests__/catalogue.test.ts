/**
 * Every key the AI assist logic returns has English copy in `messages/en/purser.json`, so stage-2 screens can
 * render `t(\`<section>.<key>\`)` without a missing string.
 */
import { describe, expect, it } from "vitest";
import en from "@/messages/en/purser.json";
import { SWITCH_GROUPS } from "@/lib/api/ai-admin/logic";

type Tree = { [k: string]: string | Tree };
const cat = en as unknown as Tree;

function has(path: string): boolean {
  let node: string | Tree | undefined = cat;
  for (const part of path.split(".")) {
    if (!node || typeof node === "string") return false;
    node = node[part];
  }
  return typeof node === "string" && node.length > 0;
}

const GROUPS: Record<string, readonly string[]> = {
  "voice.upload_problem": ["type", "empty", "tooLarge", "tooLong", "duration"],
  "voice.blocked": ["untrusted", "archived", "decided", "no_permission", "empty"],
  "voice.kind": ["task", "memory", "record_note", "reply_draft"],
  "voice.outcome": ["task", "approval", "comment"],
  "voice.origin": ["web", "app", "owner_whatsapp", "party_whatsapp", "call"],
  "voice.status": ["uploaded", "transcribing", "transcribed", "reviewed", "failed"],
  "regwatch.blocked": ["no_permission", "decided", "superseded", "no_sources", "quote_unverified", "override_note"],
  "regwatch.status": ["proposed", "approved", "applied", "rejected", "superseded"],
  "regwatch.kind": ["parameter", "threshold", "incentive", "declaration", "tax_id", "document"],
  "regwatch.effective": ["future", "in_force", "ended"],
  "regwatch.reject_problem": ["empty", "tooLong"],
  "regwatch.sourceStatus": ["ok", "failing", "blocked_by_terms"],
  "external.scope": ["needs_read", "member_cannot_draft", "owner_only", "acknowledge"],
  "external.toolState": ["approved", "changed", "not_allowed", "write_never"],
  "external.verifyBlocked": ["no_permission", "already_verified", "signature_invalid", "domain_mismatch"],
  "external.url": ["invalid", "https", "private"],
  "external.partnerStatus": ["pending_auth", "active", "needs_review", "disabled", "error"],
  "external.logStatus": ["ok", "denied", "error", "rate_limited", "blocked"],
  "exceptions.blocked": ["no_permission", "closed", "pick_one", "unknown_option"],
  "exceptions.kind": ["rolled_container", "missed_cutoff", "transshipment_delay", "eta_slip"],
  "exceptions.status": ["open", "resolved", "dismissed"],
  "skills.gate": ["active", "ready", "needs_eval", "failed", "stale", "retired"],
  "skills.blocker": ["already_active", "eval_required", "eval_stale"],
  "switches.group": [...SWITCH_GROUPS.map((g) => g.id), "other"],
  "switches.blocker": ["no_permission", "deployment_off"],
  "usage.meter": ["document_pages_read", "messages_analysed", "ai_drafts", "autonomous_actions", "assistant_questions", "voice_minutes", "ai_managed_records", "external_agent_calls", "tracked_containers"],
  "usage.unit": ["page", "message", "draft", "action", "question", "minute", "record_month", "call", "container_month"],
  "usage.budget": ["invalid", "notPositive"],
  "drafts.kind": ["message", "document", "quotation", "rule", "memory"],
  "history.groups": ["today", "yesterday", "week", "older"],
  composer: ["empty", "tooLong"],
};

describe("purser catalogue", () => {
  for (const [section, keys] of Object.entries(GROUPS)) {
    it(`has copy for ${section}.*`, () => {
      const missing = keys.filter((k) => !has(`${section}.${k}`));
      expect(missing).toEqual([]);
    });
  }

  it("never says agent", () => {
    expect(JSON.stringify(en)).not.toMatch(/\bagents?\b/i);
  });
});
