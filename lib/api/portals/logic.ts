/**
 * Portal rules (POR-02…06 and the workspace's external-users screen): what each kind of outside person can do, the
 * party role each kind needs, account validation, upload and milestone guards (allowed kinds and codes, file limits,
 * order of milestones, corrections need a note), PO acknowledgement and cargo-ready guards, and invoice and order
 * figures in exact decimals.
 */
import type { Tone } from "@/lib/api/core/types";
import { compare, money, sub, toUnits } from "@/lib/api/risk/decimal";
import { addDays } from "@/lib/api/risk/logic/insurance";
import type {
  AcknowledgeInput,
  CargoReadyInput,
  ExternalUser,
  ExternalUserCreate,
  ExternalUserKind,
  MilestoneCode,
  MilestoneInput,
  PortalCapabilities,
  PortalInvoice,
  PortalInvoiceStatus,
  PortalMilestone,
  PortalPurchaseOrder,
  PurchaseOrderStatus,
  UploadKind,
  UploadStatus,
} from "./types";

export const MILESTONE_ORDER: readonly MilestoneCode[] = [
  "CARGO_READY", "EMPTY_PICKUP", "STUFFED", "SI_SUBMITTED", "VGM_SUBMITTED", "DG_SUBMITTED", "DOCS_SUBMITTED", "GATE_IN", "CUSTOMS_CLEARED",
  "LOADED", "SAILED", "TRANSHIPMENT", "ARRIVED", "DISCHARGED", "IMPORT_CLEARED", "DELIVERED", "DOCS_TO_BANK", "PAYMENT_RECEIVED",
];

export const CAPABILITIES: Record<ExternalUserKind, PortalCapabilities> = {
  cha: { shipments: true, orders: false, invoices: false, purchase_orders: false, upload_kinds: ["checklist", "shipping_bill", "other"], milestone_codes: ["DOCS_SUBMITTED", "GATE_IN", "CUSTOMS_CLEARED"] },
  forwarder: { shipments: true, orders: false, invoices: false, purchase_orders: false, upload_kinds: ["booking_confirmation", "bl_draft", "other"], milestone_codes: ["EMPTY_PICKUP", "STUFFED", "GATE_IN", "LOADED", "SAILED", "TRANSHIPMENT", "ARRIVED", "DISCHARGED", "DELIVERED"] },
  buyer: { shipments: true, orders: true, invoices: true, purchase_orders: false, upload_kinds: [], milestone_codes: [] },
  supplier: { shipments: false, orders: false, invoices: false, purchase_orders: true, upload_kinds: ["coa", "packing_list", "other"], milestone_codes: [] },
};

/** The party role an outside person's company must have. */
export const PARTY_ROLE_FOR_KIND: Record<ExternalUserKind, "customs_broker" | "freight_forwarder" | "customer" | "supplier"> = {
  cha: "customs_broker",
  forwarder: "freight_forwarder",
  buyer: "customer",
  supplier: "supplier",
};

/** What the workspace asks each kind to upload on a shipment, and when (days before departure; null = after). */
export const REQUESTED_UPLOADS: Record<ExternalUserKind, { kind: UploadKind; daysBeforeEtd: number | null }[]> = {
  cha: [{ kind: "checklist", daysBeforeEtd: 4 }, { kind: "shipping_bill", daysBeforeEtd: 1 }],
  forwarder: [{ kind: "booking_confirmation", daysBeforeEtd: 10 }, { kind: "bl_draft", daysBeforeEtd: -1 }],
  buyer: [],
  supplier: [],
};

/* ---------------- accounts ---------------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type ExternalUserIssueCode = "email_invalid" | "name_required" | "party_required" | "party_role_mismatch" | "access_required" | "records_not_for_kind";

export function validateExternalUser(input: Partial<ExternalUserCreate>, partyRoles?: readonly string[]): { field: string; code: ExternalUserIssueCode }[] {
  const out: { field: string; code: ExternalUserIssueCode }[] = [];
  if (!input.email || !EMAIL.test(input.email.trim())) out.push({ field: "email", code: "email_invalid" });
  if (!input.name?.trim()) out.push({ field: "name", code: "name_required" });
  if (!input.party_id) out.push({ field: "party_id", code: "party_required" });
  else if (input.kind && partyRoles && !partyRoles.includes(PARTY_ROLE_FOR_KIND[input.kind])) out.push({ field: "party_id", code: "party_role_mismatch" });
  const a = input.access;
  if (a?.mode === "selected") {
    const wantsShipments = input.kind !== "supplier";
    const picked = wantsShipments ? a.shipment_ids.length : a.purchase_order_ids.length;
    if (!picked) out.push({ field: wantsShipments ? "access.shipment_ids" : "access.purchase_order_ids", code: "access_required" });
    if (wantsShipments && a.purchase_order_ids.length) out.push({ field: "access.purchase_order_ids", code: "records_not_for_kind" });
    if (!wantsShipments && a.shipment_ids.length) out.push({ field: "access.shipment_ids", code: "records_not_for_kind" });
  }
  return out;
}

export const EXTERNAL_USER_ISSUE_TEXT: Record<ExternalUserIssueCode, string> = {
  email_invalid: "Check the email address.",
  name_required: "Enter the person's name.",
  party_required: "Choose their company.",
  party_role_mismatch: "That company isn't set up for this kind of access (check its roles on the party).",
  access_required: "Pick at least one record they can see.",
  records_not_for_kind: "This kind of account can't see those records.",
};

export function userStatusTone(u: Pick<ExternalUser, "status" | "invite_expires_at">, now: number = Date.now()): Tone {
  if (u.status === "suspended") return "block";
  if (u.status === "invited") return u.invite_expires_at && new Date(u.invite_expires_at).getTime() < now ? "warn" : "info";
  return "ok";
}

export function inviteExpired(u: Pick<ExternalUser, "status" | "invite_expires_at">, now: number = Date.now()): boolean {
  return u.status === "invited" && !!u.invite_expires_at && new Date(u.invite_expires_at).getTime() < now;
}

/* ---------------- uploads ---------------- */

export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
export const UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

export type UploadIssueCode = "kind_not_allowed" | "file_required" | "file_too_large" | "file_type";

export function uploadIssues(kind: ExternalUserKind, input: { kind?: UploadKind; file?: { name: string; size: number; type: string } | null }): { field: string; code: UploadIssueCode }[] {
  const out: { field: string; code: UploadIssueCode }[] = [];
  if (!input.kind || !CAPABILITIES[kind].upload_kinds.includes(input.kind)) out.push({ field: "kind", code: "kind_not_allowed" });
  if (!input.file?.name) out.push({ field: "file", code: "file_required" });
  else {
    if (input.file.size > UPLOAD_MAX_BYTES) out.push({ field: "file", code: "file_too_large" });
    if (input.file.type && !UPLOAD_TYPES.includes(input.file.type)) out.push({ field: "file", code: "file_type" });
  }
  return out;
}

export const UPLOAD_ISSUE_TEXT: Record<UploadIssueCode, string> = {
  kind_not_allowed: "You can't upload this kind of document here.",
  file_required: "Choose a file.",
  file_too_large: "Files are up to 25 MB.",
  file_type: "Upload a PDF, a photo, a spreadsheet or a Word document.",
};

export function uploadTone(s: UploadStatus): Tone {
  return s === "accepted" ? "ok" : s === "rejected" ? "block" : "warn";
}

/* ---------------- milestones ---------------- */

/** How far in the future an "actual" time may be (clock drift, time zones). */
export const FUTURE_TOLERANCE_MS = 15 * 60_000;

export type MilestoneIssueCode = "code_not_allowed" | "time_required" | "time_in_future" | "out_of_order" | "correction_note_required";

/**
 * Guards on a milestone an outside person records: a code their kind may record, an actual time not in the future,
 * not before a milestone that comes earlier in the journey, and a note when correcting one already recorded.
 */
export function milestoneIssues(kind: ExternalUserKind, input: Partial<MilestoneInput>, existing: readonly PortalMilestone[], now: number = Date.now()): { field: string; code: MilestoneIssueCode }[] {
  const out: { field: string; code: MilestoneIssueCode }[] = [];
  if (!input.code || !CAPABILITIES[kind].milestone_codes.includes(input.code)) return [{ field: "code", code: "code_not_allowed" }];
  if (!input.actual_at) return [{ field: "actual_at", code: "time_required" }];
  const at = new Date(input.actual_at).getTime();
  if (!Number.isFinite(at)) return [{ field: "actual_at", code: "time_required" }];
  if (at > now + FUTURE_TOLERANCE_MS) out.push({ field: "actual_at", code: "time_in_future" });
  const idx = MILESTONE_ORDER.indexOf(input.code);
  const earlier = existing.filter((m) => m.actual_at && MILESTONE_ORDER.indexOf(m.code) < idx);
  if (earlier.some((m) => new Date(m.actual_at as string).getTime() > at)) out.push({ field: "actual_at", code: "out_of_order" });
  const later = existing.filter((m) => m.actual_at && MILESTONE_ORDER.indexOf(m.code) > idx);
  if (later.some((m) => new Date(m.actual_at as string).getTime() < at)) out.push({ field: "actual_at", code: "out_of_order" });
  if (existing.some((m) => m.code === input.code && m.actual_at) && !input.note?.trim()) out.push({ field: "note", code: "correction_note_required" });
  return out;
}

export const MILESTONE_ISSUE_TEXT: Record<MilestoneIssueCode, string> = {
  code_not_allowed: "You can't record this milestone.",
  time_required: "Enter when it happened.",
  time_in_future: "The time can't be in the future.",
  out_of_order: "That time doesn't fit the order of the journey. Check the date and time zone.",
  correction_note_required: "This milestone is already recorded. Say what you are correcting.",
};

/** The next milestones a person of this kind could record (the dialog's default choice first). */
export function nextMilestones(kind: ExternalUserKind, existing: readonly PortalMilestone[]): MilestoneCode[] {
  const done = new Set(existing.filter((m) => m.actual_at).map((m) => m.code));
  return CAPABILITIES[kind].milestone_codes.filter((c) => !done.has(c));
}

/* ---------------- purchase orders (supplier) ---------------- */

export type PoIssueCode = "not_open" | "promised_date_required" | "promised_date_past" | "reason_required" | "not_acknowledged" | "ready_date_required" | "ready_before_ack" | "ready_too_far" | "coa_required" | "packages_invalid" | "weight_invalid";

export const PO_REASON_MIN = 10;
export const READY_HORIZON_DAYS = 120;

export function acknowledgeIssues(po: Pick<PortalPurchaseOrder, "status">, input: Partial<AcknowledgeInput>, today: string = new Date().toISOString().slice(0, 10)): { field: string; code: PoIssueCode }[] {
  if (po.status !== "sent") return [{ field: "decision", code: "not_open" }];
  if (input.decision === "decline") return ((input as { reason?: string }).reason ?? "").trim().length < PO_REASON_MIN ? [{ field: "reason", code: "reason_required" }] : [];
  const promised = (input as { promised_date?: string }).promised_date;
  if (!promised) return [{ field: "promised_date", code: "promised_date_required" }];
  if (promised < today) return [{ field: "promised_date", code: "promised_date_past" }];
  return [];
}

export function cargoReadyIssues(po: Pick<PortalPurchaseOrder, "status" | "acknowledged_at" | "coa_required" | "coa_uploaded">, input: Partial<CargoReadyInput>, today: string = new Date().toISOString().slice(0, 10)): { field: string; code: PoIssueCode }[] {
  if (po.status !== "acknowledged" && po.status !== "cargo_ready") return [{ field: "ready_on", code: "not_acknowledged" }];
  const out: { field: string; code: PoIssueCode }[] = [];
  if (!input.ready_on) out.push({ field: "ready_on", code: "ready_date_required" });
  else {
    if (po.acknowledged_at && input.ready_on < po.acknowledged_at.slice(0, 10)) out.push({ field: "ready_on", code: "ready_before_ack" });
    if (input.ready_on > addDays(today, READY_HORIZON_DAYS)) out.push({ field: "ready_on", code: "ready_too_far" });
  }
  if (input.packages != null && (!Number.isInteger(input.packages) || input.packages <= 0)) out.push({ field: "packages", code: "packages_invalid" });
  if (input.gross_weight_kg != null) {
    let ok = false;
    try {
      ok = toUnits(input.gross_weight_kg) > BigInt(0);
    } catch {
      ok = false;
    }
    if (!ok) out.push({ field: "gross_weight_kg", code: "weight_invalid" });
  }
  if (po.coa_required && !po.coa_uploaded) out.push({ field: "ready_on", code: "coa_required" });
  return out;
}

export const PO_ISSUE_TEXT: Record<PoIssueCode, string> = {
  not_open: "This order was already answered.",
  promised_date_required: "Enter the date you can deliver.",
  promised_date_past: "The delivery date can't be in the past.",
  reason_required: `Say why in at least ${PO_REASON_MIN} characters.`,
  not_acknowledged: "Accept the order before reporting cargo ready.",
  ready_date_required: "Enter when the cargo is ready.",
  ready_before_ack: "The cargo can't be ready before you accepted the order.",
  ready_too_far: `Report cargo ready within ${READY_HORIZON_DAYS} days.`,
  coa_required: "Upload the certificate of analysis first.",
  packages_invalid: "Packages is a whole number above zero.",
  weight_invalid: "Enter the gross weight in kilograms.",
};

export function poTone(s: PurchaseOrderStatus): Tone {
  switch (s) {
    case "sent":
      return "warn";
    case "declined":
      return "block";
    case "cargo_ready":
    case "shipped":
      return "ok";
    case "acknowledged":
      return "info";
    default:
      return "neutral";
  }
}

/** Promised after the date we need it. */
export function isLatePromise(requiredBy: string, promised: string): boolean {
  return promised > requiredBy;
}

/* ---------------- invoices and orders (buyer) ---------------- */

/** Balance and status of an invoice today: paid, partly paid, overdue (past due with a balance), open. */
export function invoiceState(inv: Pick<PortalInvoice, "amount" | "paid" | "due_on">, today: string = new Date().toISOString().slice(0, 10)): { balance: PortalInvoice["balance"]; status: PortalInvoiceStatus } {
  const balance = money(sub(inv.amount.amount, inv.paid.amount, 8), inv.amount.currency);
  if (toUnits(balance.amount) <= BigInt(0)) return { balance: money("0", inv.amount.currency), status: "paid" };
  if (inv.due_on < today) return { balance, status: "overdue" };
  return { balance, status: compare(inv.paid.amount, "0") > 0 ? "partly_paid" : "open" };
}

export function invoiceTone(s: PortalInvoiceStatus): Tone {
  return s === "paid" ? "ok" : s === "overdue" ? "block" : s === "partly_paid" ? "warn" : "neutral";
}

/**
 * The locale outside pages format numbers and dates in: the viewer's own tag when its language is the page's
 * language, else the page's language with the viewer's region ("de-DE" reading English → "en-DE"), so a sentence in
 * English never carries a German or Chinese date. Region comes from the preferred tag, then the browser's.
 */
export function viewerFormatLocale(uiLocale: string, preferred?: string | null, browser?: string | null): string {
  const uiLang = uiLocale.split("-")[0].toLowerCase();
  const tags = [preferred, browser].filter((x): x is string => !!x);
  const same = tags.find((tag) => tag.split("-")[0].toLowerCase() === uiLang);
  const pick = (tag: string) => {
    try {
      return Intl.getCanonicalLocales(tag)[0];
    } catch {
      return uiLang;
    }
  };
  if (same) return pick(same);
  const region = tags.map((tag) => tag.split("-").slice(1).find((p) => /^([A-Za-z]{2}|\d{3})$/.test(p))).find(Boolean);
  return pick(region ? `${uiLang}-${region.toUpperCase()}` : uiLang);
}
