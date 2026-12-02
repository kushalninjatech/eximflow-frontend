/**
 * Decisions around one approval: the undo countdown ("Sending in 0:42 · Undo", then "Sent for you"), batch
 * approve eligibility, phone swipe rules, why it was routed to a person, and its card view model (the props
 * `ApprovalCard` from components/ai renders, minus handlers). Labels are message keys in the `ai` namespace.
 */
import { ACTION_SPECS, UNDO_WINDOW_SECONDS, deskOf, type AutonomyLevel, type DeskKey, type RouteReason } from "@/lib/api/autonomy/catalogue";
import { ratioToPercent } from "@/lib/api/autonomy/logic/decimal";
import type { Approval } from "../types";
import { messageOf, reasoningOf, type EvidenceRef } from "./payload";
import { isLowRisk, risksOf, type LimitRefusal, type RiskItem } from "./risk";

/* ------------------------------------------------------------------ undo */

export interface UndoState {
  /** Undo is still possible. */
  open: boolean;
  /** Milliseconds left in the window (0 when closed). */
  remainingMs: number;
  /** When it closes (ISO), or null when there's no outbox hold. */
  until: string | null;
  /** "sending" while the window is open, "sent" after, "undone" when cancelled, "none" for internal decisions. */
  phase: "sending" | "sent" | "undone" | "none";
}

/** The undo window of a decided approval, from its outbox hold (`outbox_not_before`). */
export function undoState(a: Pick<Approval, "status" | "outbox_item_id" | "outbox_not_before" | "action_type">, now: number): UndoState {
  if (a.status === "cancelled") return { open: false, remainingMs: 0, until: null, phase: "undone" };
  if (ACTION_SPECS[a.action_type].appliesInternally || !a.outbox_item_id) return { open: false, remainingMs: 0, until: null, phase: "none" };
  if (a.status !== "approved" && a.status !== "edited_and_approved") return { open: false, remainingMs: 0, until: null, phase: "none" };
  const until = a.outbox_not_before ?? null;
  const remainingMs = until ? Math.max(0, Date.parse(until) - now) : 0;
  return { open: remainingMs > 0, remainingMs, until, phase: remainingMs > 0 ? "sending" : "sent" };
}

/** Seconds of undo the card offers after approving (0 for internal decisions). */
export function undoSecondsFor(a: Pick<Approval, "action_type">): number {
  return ACTION_SPECS[a.action_type].appliesInternally ? 0 : UNDO_WINDOW_SECONDS;
}

/* ------------------------------------------------------------------ batch and swipe */

export type BatchExclusion = "not_pending" | "expired" | "risky" | "needs_edit";

/** Batch approve takes low-risk items only (plan §6.4); everything else needs its own look. */
export function batchExclusion(a: Approval, now: number): BatchExclusion | null {
  if (a.status !== "pending") return "not_pending";
  if (a.expires_at && Date.parse(a.expires_at) <= now) return "expired";
  if (a.scan_findings.length) return "needs_edit";
  if (!isLowRisk(a)) return "risky";
  return null;
}

export function partitionBatch(items: readonly Approval[], now: number): { eligible: Approval[]; excluded: { approval: Approval; reason: BatchExclusion }[] } {
  const eligible: Approval[] = [];
  const excluded: { approval: Approval; reason: BatchExclusion }[] = [];
  for (const a of items) {
    const reason = batchExclusion(a, now);
    if (reason) excluded.push({ approval: a, reason });
    else eligible.push(a);
  }
  return { eligible, excluded };
}

/**
 * Phone swipe (AI-05): "approve" goes straight through for low-risk items; "confirm" asks first (risky); "open"
 * means the swipe can't approve it — it needs an edit, is above the limit, or is tier C (bank details, deleting
 * data: web with step-up only, ADR 0210 §7).
 */
export type SwipeAction = "approve" | "confirm" | "open";

export function swipeAction(a: Approval, limit: LimitRefusal | null = null): SwipeAction {
  if (a.scan_findings.length || limit) return "open";
  if (a.action_type === "change_bank_details" || a.action_type === "delete_data") return "open";
  return isLowRisk(a) ? "approve" : "confirm";
}

/* ------------------------------------------------------------------ routing */

/** The level badge for the policy that routed it here (ApprovalCard's `policy`). */
export function routedLevel(reason: RouteReason): AutonomyLevel | "never" {
  switch (reason) {
    case "never_automatic":
    case "sensitive_recipient":
      return "never";
    case "low_confidence":
      return "ask_if_unsure";
    case "policy_allows":
      return "act_then_tell";
    default:
      return "always_ask";
  }
}

/** Whether "Allow similar" can apply to this kind of item at all (role is checked separately). */
export function allowSimilarPossible(a: Approval): boolean {
  return !a.never_automatic && !["never_automatic", "sensitive_recipient", "first_contact", "sent_by_person"].includes(a.route_reason) && a.automation !== null && a.automation !== "purser";
}

/* ------------------------------------------------------------------ card view model */

/** Message key (ai namespace) of the approve button: verb first, naming the outcome. */
export function approveLabelKey(a: Pick<Approval, "action_type" | "channel">): string {
  switch (a.action_type) {
    case "select_freight_quote":
      return "approvals.approve.chooseQuote";
    case "finalize_document":
      return "approvals.approve.finalize";
    case "move_money":
      return "approvals.approve.pay";
    case "change_bank_details":
      return "approvals.approve.bankDetails";
    case "government_filing":
      return "approvals.approve.file";
    case "accept_lc_amendment":
      return "approvals.approve.acceptAmendment";
    case "change_buyer_commitment":
      return "approvals.approve.commitment";
    case "delete_data":
      return "approvals.approve.delete";
    case "confirm_memory":
      return "approvals.approve.remember";
    case "adopt_rule":
      return "approvals.approve.addRule";
    case "submit_shipping_instructions":
      return "approvals.approve.submitSi";
    default:
      return a.channel === "whatsapp" ? "approvals.approve.sendWhatsapp" : "approvals.approve.send";
  }
}

export interface ApprovalCardModel {
  id: string;
  title: string;
  desk: DeskKey | null;
  /** "Logistics desk" or the automation's name when there's no desk. */
  sourceName: string;
  recipient: { name: string; country?: string; channel?: string; detail?: string } | undefined;
  why: string | null;
  trigger: string | null;
  ifApproved: string | null;
  amount: Approval["money"];
  evidence: EvidenceRef[];
  risks: RiskItem[];
  policy: { level: AutonomyLevel | "never"; label: string };
  /** 0..1, for `<Confidence>`; null when the AI gave none. */
  confidence: number | null;
  preview: { subject: string | null; body: string } | null;
  approveLabelKey: string;
  undoSeconds: number;
  subjectRef: string | null;
  lowRisk: boolean;
}

export function toCardModel(a: Approval, deskName: (d: DeskKey) => string, limit: LimitRefusal | null = null): ApprovalCardModel {
  const desk = deskOf({ desk: a.desk, automation: a.automation, subject_type: a.subject_type, action_type: a.action_type });
  const r = reasoningOf(a.reasoning);
  const msg = messageOf(a.payload);
  const contacts = a.recipient.contacts.map((c) => c.name).filter(Boolean).join(", ");
  const pct = ratioToPercent(a.confidence, 2);
  return {
    id: a.id,
    title: a.summary,
    desk,
    sourceName: desk ? deskName(desk) : a.automation_name,
    recipient: a.recipient.party_name || a.target_system
      ? { name: a.recipient.party_name ?? a.target_system ?? "", country: a.recipient_country ?? undefined, channel: a.channel ?? undefined, detail: contacts || undefined }
      : undefined,
    why: r.reasoning,
    trigger: r.trigger,
    ifApproved: r.if_approved,
    amount: a.money,
    evidence: r.evidence,
    risks: risksOf(a, { limit }),
    policy: { level: routedLevel(a.route_reason), label: a.route_reason_label },
    confidence: pct === null ? null : pct / 100,
    preview: msg ? { subject: msg.subject, body: msg.body } : null,
    approveLabelKey: approveLabelKey(a),
    undoSeconds: undoSecondsFor(a),
    subjectRef: a.subject_ref ?? null,
    lowRisk: isLowRisk(a),
  };
}
