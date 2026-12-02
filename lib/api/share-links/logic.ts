/**
 * Share-link rules (SHP-21, POR-01): expiry bounds, recipient, which documents may be shared (final versions only;
 * commercial ones only when the link allows it), link status, the public milestone timeline and its progress.
 */
import type { Tone } from "@/lib/api/core/types";
import type { MilestoneCode, PublicMilestone, ShareLink, ShareLinkCreate, ShareLinkStatus } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const EXPIRY_MIN_MS = HOUR;
export const EXPIRY_MAX_DAYS = 90;
/** Expiry choices the dialog offers (days). */
export const EXPIRY_PRESETS = [1, 7, 30, 90] as const;
/** Active links per shipment. */
export const MAX_ACTIVE_LINKS = 20;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** What the dialog needs to know about the shipment's documents. */
export interface ShareableDocument {
  id: string;
  shipment_id: string;
  status: string;
  commercial: boolean;
}

export const FINAL_DOCUMENT_STATUSES: ReadonlySet<string> = new Set(["approved", "issued", "submitted", "accepted"]);

export function isShareable(d: Pick<ShareableDocument, "status">): boolean {
  return FINAL_DOCUMENT_STATUSES.has(d.status);
}

export type ShareIssueCode =
  | "shipment_required"
  | "recipient_required"
  | "email_invalid"
  | "expiry_required"
  | "expiry_too_soon"
  | "expiry_too_far"
  | "documents_required"
  | "document_not_in_shipment"
  | "document_not_final"
  | "commercial_not_allowed";

export interface ShareIssue {
  field: string;
  code: ShareIssueCode;
}

export function validateShareLink(input: Partial<ShareLinkCreate>, documents: readonly ShareableDocument[], now: number = Date.now()): ShareIssue[] {
  const out: ShareIssue[] = [];
  if (!input.shipment_id) out.push({ field: "shipment_id", code: "shipment_required" });
  if (!input.recipient_name?.trim()) out.push({ field: "recipient_name", code: "recipient_required" });
  if (input.recipient_email && !EMAIL.test(input.recipient_email.trim())) out.push({ field: "recipient_email", code: "email_invalid" });
  if (!input.expires_at) out.push({ field: "expires_at", code: "expiry_required" });
  else {
    const at = new Date(input.expires_at).getTime();
    if (!Number.isFinite(at) || at - now < EXPIRY_MIN_MS) out.push({ field: "expires_at", code: "expiry_too_soon" });
    else if (at - now > EXPIRY_MAX_DAYS * DAY + HOUR) out.push({ field: "expires_at", code: "expiry_too_far" });
  }
  if (input.subject_type === "document_set") {
    const ids = input.document_ids ?? [];
    if (!ids.length) out.push({ field: "document_ids", code: "documents_required" });
    ids.forEach((id, i) => {
      const d = documents.find((x) => x.id === id);
      if (!d || d.shipment_id !== input.shipment_id) out.push({ field: `document_ids.${i}`, code: "document_not_in_shipment" });
      else if (!isShareable(d)) out.push({ field: `document_ids.${i}`, code: "document_not_final" });
      else if (d.commercial && !input.show_commercial) out.push({ field: `document_ids.${i}`, code: "commercial_not_allowed" });
    });
  }
  return out;
}

export const SHARE_ISSUE_TEXT: Record<ShareIssueCode, string> = {
  shipment_required: "Choose the shipment to share.",
  recipient_required: "Say who the link is for.",
  email_invalid: "Check the email address.",
  expiry_required: "Choose when the link expires.",
  expiry_too_soon: "The link must stay open for at least an hour.",
  expiry_too_far: `Links expire within ${EXPIRY_MAX_DAYS} days.`,
  documents_required: "Choose at least one document.",
  document_not_in_shipment: "That document isn't part of this shipment.",
  document_not_final: "Only final documents can be shared, not drafts.",
  commercial_not_allowed: "Turn on “Show prices and values” to share commercial documents.",
};

/** The status of a link at `now` (the server sends it too; the UI recomputes as time passes). */
export function linkStatus(l: Pick<ShareLink, "revoked_at" | "expires_at">, now: number = Date.now()): ShareLinkStatus {
  if (l.revoked_at) return "revoked";
  return new Date(l.expires_at).getTime() <= now ? "expired" : "active";
}

export function linkTone(s: ShareLinkStatus): Tone {
  return s === "active" ? "ok" : s === "revoked" ? "block" : "neutral";
}

/** Expiry `days` from now, at the end of the hour (what a preset sends). */
export function expiryFromPreset(days: number, now: number = Date.now()): string {
  const at = new Date(now + days * DAY);
  at.setUTCMinutes(59, 59, 0);
  return at.toISOString();
}

/** Documents a link shows: final ones; commercial only when allowed; for a set, only the chosen ones. */
export function visibleDocuments<T extends ShareableDocument>(docs: readonly T[], link: Pick<ShareLink, "subject_type" | "document_ids" | "show_commercial">): T[] {
  return docs.filter((d) => isShareable(d) && (link.show_commercial || !d.commercial) && (link.subject_type === "shipment" || link.document_ids.includes(d.id)));
}

/** A URL-safe random token (32 characters). */
export function newToken(random: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 32; i++) out += alphabet[Math.floor(random() * alphabet.length)];
  return out;
}

export function tokenHint(token: string): string {
  return token.slice(-4);
}

/** The public URL for a token on this origin. */
export function shareUrl(token: string, origin = typeof window === "undefined" ? "" : window.location.origin): string {
  return `${origin}/s/${token}`;
}

/* ---------------- timeline ---------------- */

export interface TimelineStep extends PublicMilestone {
  state: "done" | "current" | "upcoming";
  /** Actual later than planned by more than a day. */
  late: boolean;
}

/** Milestones with done / current / upcoming, for the public tracker. */
export function timeline(milestones: readonly PublicMilestone[], now: number = Date.now()): TimelineStep[] {
  const lastDone = milestones.reduce((idx, m, i) => (m.actual_at ? i : idx), -1);
  return milestones.map((m, i) => {
    const late = !!m.planned_at && (m.actual_at ? new Date(m.actual_at).getTime() - new Date(m.planned_at).getTime() > DAY : new Date(m.planned_at).getTime() + DAY < now);
    return { ...m, state: m.actual_at ? "done" : i === lastDone + 1 ? "current" : "upcoming", late };
  });
}

/** Share of milestones done, 0..100. */
export function progressPct(milestones: readonly Pick<PublicMilestone, "actual_at">[]): number {
  if (!milestones.length) return 0;
  return Math.round((milestones.filter((m) => m.actual_at).length / milestones.length) * 100);
}

/** The latest milestone that happened (the public page's headline). */
export function latestMilestone<T extends Pick<PublicMilestone, "actual_at"> & { code: MilestoneCode }>(milestones: readonly T[]): T | null {
  return [...milestones].filter((m) => m.actual_at).sort((a, b) => (b.actual_at ?? "").localeCompare(a.actual_at ?? ""))[0] ?? null;
}
