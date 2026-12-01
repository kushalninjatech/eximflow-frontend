// Module-level mock state for approvals: mutations change it so the UI reacts (approve → item leaves the queue).
import { ApiError, HOUR, MIN, fromNow, mockNotFound } from "@/lib/api/core";
import { demoUser } from "@/lib/auth/session";
import { AUTO_APPROVED_TODAY, approvalsFixture } from "./fixtures";
import { autonomyEligibility } from "./policy";
import type { Approval, ApprovalQueue, ApproveInput, CorrectionRequestInput } from "./types";

interface AutonomyPolicy {
  action_type: Approval["action_type"];
  recipient: string;
  recipient_class: Approval["target"]["recipient_class"];
  created_at: string;
}

let approvals: Approval[] | null = null;
let policies: AutonomyPolicy[] = [];
let seq = 0;

function all(): Approval[] {
  if (!approvals) approvals = approvalsFixture();
  return approvals;
}

/** Tests only: back to the fixture. */
export function resetApprovalsMock(): void {
  approvals = null;
  policies = [];
  seq = 0;
}

export function autonomyPoliciesMock(): readonly AutonomyPolicy[] {
  return policies;
}

export function listApprovalsMock(status: Approval["status"] = "pending"): ApprovalQueue {
  return { items: all().filter((a) => a.status === status), next_cursor: null, auto_approved_today: AUTO_APPROVED_TODAY };
}

export function getApprovalMock(id: string): Approval {
  return all().find((a) => a.id === id) ?? mockNotFound("Approval");
}

function pending(id: string): Approval {
  const a = getApprovalMock(id);
  if (a.status !== "pending") throw new ApiError({ title: "Conflict", status: 409, detail: `This approval was already ${a.status}` });
  return a;
}

export function approveMock(id: string, input: ApproveInput = {}): Approval {
  const a = pending(id);
  if (input.allow_similar) {
    const ok = autonomyEligibility(a, demoUser.role);
    if (!ok.allowed) throw new ApiError({ title: "Forbidden", status: 403, detail: ok.reason });
    policies.push({ action_type: a.action_type, recipient: a.target.short_name, recipient_class: a.target.recipient_class, created_at: new Date().toISOString() });
  }
  if (input.edits) {
    const e = input.edits;
    if ("option_index" in e) {
      if (a.payload.kind !== "quotes" || !a.payload.options[e.option_index]) {
        throw new ApiError({ title: "Invalid edit", status: 422, detail: "That quote is not part of this approval" });
      }
    } else if (a.payload.kind === "message") {
      a.payload = { ...a.payload, subject: e.subject ?? a.payload.subject, body: e.body ?? a.payload.body };
    }
    a.edits = e;
  }
  a.status = "approved";
  a.allow_similar = !!input.allow_similar;
  a.resolved_at = new Date().toISOString();
  a.resolved_by = demoUser.id;
  return a;
}

export function rejectMock(id: string, reason: string): Approval {
  const a = pending(id);
  if (!reason.trim()) throw new ApiError({ title: "Reason required", status: 422, detail: "Say why, so the suggestion improves" });
  a.status = "rejected";
  a.reject_reason = reason.trim();
  a.resolved_at = new Date().toISOString();
  a.resolved_by = demoUser.id;
  return a;
}

function correctionBody(input: CorrectionRequestInput): string {
  const lines = input.corrections.map((c, i) => `${i + 1}. ${c}`).join("\n");
  return `Hi team,\n\nPlease amend ${input.document_title} ${input.document_reference} and share ${input.next_version_label}:\n\n${lines}\n\nEverything else matches. Thanks,\n${input.sender_name} · ${input.company_name}`;
}

/**
 * Document review → "Send correction request". Replaces any pending suggestion for the same document
 * (the Document check's own draft) with one built from the person's decisions, at the top of the queue.
 */
export function createCorrectionRequestMock(input: CorrectionRequestInput): Approval {
  if (input.corrections.length === 0) throw new ApiError({ title: "Nothing to correct", status: 422, detail: "Add at least one finding to the correction request" });
  const list = all();
  const prior = list.findIndex((a) => a.status === "pending" && a.document_id === input.document_id);
  if (prior >= 0) list.splice(prior, 1);
  seq += 1;
  const n = input.corrections.length;
  const kept = [
    input.accepted.length ? `${input.accepted.length} accepted as is` : "",
    input.dismissed.length ? `${input.dismissed.length} marked not an issue` : "",
  ].filter(Boolean);
  const a: Approval = {
    id: `apr-${input.document_id.replace(/^doc-/, "")}-r${seq}-${Date.now().toString(36)}`,
    status: "pending",
    action_type: "send_message",
    title: n === 1 ? "Request 1 correction" : `Request ${n} corrections`,
    automation: "Document check",
    confidence: input.confidence,
    created_at: new Date().toISOString(),
    expires_at: fromNow(2 * HOUR + 10 * MIN),
    deadline_label: `${input.document_title} approval`,
    tone: "block",
    filter: "deadline",
    target: { name: input.recipient.name, short_name: input.recipient.short_name, channel: "email", recipient_class: input.recipient.recipient_class },
    shipment_ref: input.shipment_ref,
    document_id: input.document_id,
    reasoning: {
      trigger: input.source_line,
      reasoning: `You reviewed the findings: ${n} to correct${kept.length ? `, ${kept.join(", ")}` : ""}.`,
      if_approved: `Email goes out, follow-up set for 3 h. The document stays unapproved until ${input.next_version_label} passes the cross-check.`,
    },
    payload: {
      kind: "message",
      subject: `${input.shipment_ref} · ${input.document_title} · ${n} correction${n === 1 ? "" : "s"}`,
      body: correctionBody(input),
    },
    risk_flags: [],
    cta: "Approve & send",
  };
  list.unshift(a);
  return a;
}
