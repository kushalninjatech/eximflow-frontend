/**
 * The claims mock backend: in-memory claims seeded from fixtures, enforcing the backend's rules — permissions
 * (trade:write moves claims; claims:settle records settlements, recoveries and approves payouts, never the person
 * who proposed it), the state machine and its guards (409 for moves the machine refuses, 422 for missing data),
 * settlement amount = agreed, credit notes as dependents (archive → 409 has_dependents), 412/428 versions,
 * idempotent creates, evidence limits, and stream events.
 */
import type { Dependent } from "@/lib/api/core/errors";
import { add, convert, money } from "@/lib/api/risk/decimal";
import { actingAs, archivedRefusal, checkVersion, createIdempotency, emit, hasDependents, invalid, matches as textMatches, need, newId, notFound, nowIso, omit, pageOf, refuse, todayIso } from "@/lib/api/risk/mock-kit";
import { policySnapshot, registerPolicyClaimsCounter } from "@/lib/api/risk/mock/state";
import {
  APPROVAL_REFUSAL_TEXT,
  archiveRefusal,
  canEdit,
  CLAIM_ISSUE_TEXT,
  claimDeadlines,
  claimRef,
  groupClaims,
  isOpen,
  netOf,
  RECOVERY_ISSUE_TEXT,
  recoveryIssues,
  settlementApprovalRefusal,
  SETTLEMENT_ISSUE_TEXT,
  settlementIssues,
  settlementNeedsApproval,
  timeBarOf,
  TRANSITION_ISSUE_TEXT,
  transitionIssues,
  validateClaim,
  type TransitionIssueCode,
} from "../logic";
import type {
  Claim,
  ClaimBoard,
  ClaimCreate,
  ClaimDetail,
  ClaimEvent,
  ClaimFilters,
  ClaimGroupBy,
  ClaimTransition,
  ClaimUpdate,
  EvidenceInput,
  Page,
  RecoveryInput,
  SettlementDecision,
  SettlementInput,
} from "../types";
import { BASE_CURRENCY, claimsSeed, FX_TO_BASE } from "./fixtures";

/** Evidence upload limits (the files service enforces the same). */
export const EVIDENCE_MAX_BYTES = 25 * 1024 * 1024;
export const EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "message/rfc822"];

/* ---------------- derived fields ---------------- */

function deadlineCtx(policyId: string | null) {
  const p = policyId ? policySnapshot(policyId) : null;
  return { notice_days: p?.marine?.notice_days ?? null, notification_days: p?.credit?.notification_days ?? null, waiting_days: p?.credit?.waiting_days ?? null };
}

/** Recompute everything the server derives: recovered, net, base equivalent, evidence count, time bar. */
function derive(c: Omit<ClaimDetail, "recovered" | "net" | "claimed_base" | "fx_rate" | "evidence_count" | "time_bar" | "settlement_pending"> & Partial<ClaimDetail>): ClaimDetail {
  const cur = c.claimed.currency;
  const recovered = money(add(c.recoveries.map((r) => r.amount.amount), 8), cur);
  const rate = cur === BASE_CURRENCY ? null : (c.fx_rate ?? FX_TO_BASE[cur] ?? null);
  const base: ClaimDetail = {
    ...(c as ClaimDetail),
    recovered,
    claimed_base: rate ? convert(c.claimed, rate, BASE_CURRENCY) : null,
    fx_rate: rate,
    evidence_count: c.evidence.length,
    settlement_pending: c.settlement?.approval.status === "pending",
    net: money("0", cur),
    time_bar: null,
  };
  base.net = netOf(base);
  // The time bar stays as computed while the claim is open; closed claims keep their last one.
  const deadlines = claimDeadlines(base, deadlineCtx(c.policy_id));
  base.time_bar = deadlines.length ? timeBarOf(deadlines) : (c.time_bar ?? null);
  return base;
}

function build() {
  const rows = claimsSeed().map(({ ageDays, version, archived, ...seed }) =>
    derive({ ...seed, version: version ?? Math.max(1, seed.events.length), archived_at: archived ? new Date(Date.now() - 200 * 86_400_000).toISOString() : null, created_at: new Date(Date.now() - ageDays * 86_400_000).toISOString(), updated_at: seed.events.at(-1)?.at ?? new Date().toISOString() }),
  );
  return { claims: rows, idem: createIdempotency(), seq: 40 };
}

let db = build();

registerPolicyClaimsCounter((policyId) => db.claims.filter((c) => c.policy_id === policyId && !c.archived_at && isOpen(c)).length);

export function resetClaimsMock(): void {
  db = build();
}

/* ---------------- helpers ---------------- */

function row(id: string): ClaimDetail {
  return db.claims.find((c) => c.id === id) ?? notFound("Claim");
}

function summary(c: ClaimDetail): Claim {
  return omit(c, ["description", "quantity_affected", "root_cause", "corrective_action", "survey", "settlement", "recoveries", "evidence", "rejection_reason", "withdrawal_reason", "due_date", "events"]);
}

function save(next: ClaimDetail, event: string, payload: Record<string, unknown> = {}): ClaimDetail {
  const d = derive({ ...next, updated_at: nowIso() });
  db.claims = db.claims.map((c) => (c.id === d.id ? d : c));
  emit(event, "claim", d.id, { status: d.status, shipment_id: d.shipment_id, policy_id: d.policy_id, party_id: d.counterparty.party_id, ...payload });
  return d;
}

const ev = (kind: ClaimEvent["kind"], from: ClaimEvent["from"], to: ClaimEvent["to"], text: string | null = null): ClaimEvent => ({ at: nowIso(), by_name: actingAs().name, kind, from, to, text });

function filtered(f: ClaimFilters): ClaimDetail[] {
  if (f.include_archived) need("records:archived", "Only owners and admins can see archived records.");
  const statuses = f.status ? (Array.isArray(f.status) ? f.status : [f.status]) : null;
  return db.claims
    .filter((c) => f.include_archived || !c.archived_at)
    .filter((c) => !f.kind || c.kind === f.kind)
    .filter((c) => !f.direction || c.direction === f.direction)
    .filter((c) => !statuses || statuses.includes(c.status))
    .filter((c) => !f.party_id || c.counterparty.party_id === f.party_id)
    .filter((c) => !f.shipment_id || c.shipment_id === f.shipment_id)
    .filter((c) => !f.policy_id || c.policy_id === f.policy_id)
    .filter((c) => !f.open || isOpen(c))
    .filter((c) => textMatches(f.q, c.ref, c.title, c.counterparty.name, c.buyer_name, c.shipment_ref, c.invoice_ref, c.sales_order_ref))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/* ---------------- reads ---------------- */

export function listClaims(filters: ClaimFilters = {}, opts: { cursor?: string | null; limit?: number } = {}): Page<Claim> {
  need("trade:read");
  const page = pageOf(filtered(filters), opts.cursor, opts.limit);
  return { ...page, items: page.items.map(summary) };
}

export function claimBoard(groupBy: ClaimGroupBy, filters: ClaimFilters & { show_empty?: boolean } = {}): ClaimBoard {
  need("trade:read");
  const board = groupClaims(filtered(filters).map(summary), groupBy, (k) => k, !!filters.show_empty);
  return { ...board, groups: board.groups.map((g) => ({ ...g, items: g.items.slice(0, 20) })) };
}

export function getClaim(id: string): ClaimDetail {
  need("trade:read");
  return row(id);
}

/* ---------------- writes ---------------- */

function claimInvalid(issues: ReturnType<typeof validateClaim>): never {
  return invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: CLAIM_ISSUE_TEXT[i.code] })));
}

function checkPolicy(body: Pick<ClaimCreate, "policy_id" | "kind">): string | null {
  if (!body.policy_id) return null;
  const p = policySnapshot(body.policy_id);
  if (!p) return invalid([{ field: "policy_id", code: "policy_not_found", msg: "That insurance policy doesn't exist." }]);
  const wantCredit = body.kind === "credit_insurance";
  if (wantCredit !== (p.kind === "credit")) invalid([{ field: "policy_id", code: "policy_kind_mismatch", msg: wantCredit ? "Choose a credit insurance policy." : "Choose a marine policy." }]);
  return p.policy_no;
}

export function createClaim(body: ClaimCreate, key?: string): ClaimDetail {
  need("trade:write", "Your role can't record claims.");
  return db.idem.run(key, () => {
    const issues = validateClaim(body, todayIso());
    if (issues.length) claimInvalid(issues);
    const policyNo = checkPolicy(body);
    db.seq += 1;
    const actor = actingAs();
    const now = nowIso();
    const d = derive({
      id: newId(),
      ref: claimRef(new Date().getUTCFullYear(), db.seq),
      kind: body.kind,
      direction: body.direction,
      status: "draft",
      title: body.title.trim(),
      counterparty: body.counterparty,
      buyer_name: body.buyer_name ?? null,
      shipment_id: body.shipment_id ?? null,
      shipment_ref: body.shipment_ref ?? null,
      sales_order_ref: body.sales_order_ref ?? null,
      invoice_ref: body.invoice_ref ?? null,
      policy_id: body.policy_id ?? null,
      policy_no: policyNo,
      claimed: money(body.claimed.amount, body.claimed.currency),
      assessed: null,
      agreed: null,
      settled: null,
      fx_rate: body.fx_rate ?? null,
      incident_date: body.incident_date ?? null,
      discovered_on: body.discovered_on ?? null,
      notified_on: body.notified_on ?? null,
      due_date: body.due_date ?? null,
      owner_id: body.owner_id ?? actor.id,
      owner_name: body.owner_id && body.owner_id !== actor.id ? null : actor.name,
      description: body.description ?? null,
      quantity_affected: body.quantity_affected ?? null,
      root_cause: null,
      corrective_action: null,
      survey: null,
      settlement: null,
      recoveries: [],
      evidence: [],
      rejection_reason: null,
      withdrawal_reason: null,
      events: [ev("created", null, "draft")],
      version: 1,
      archived_at: null,
      created_at: now,
      updated_at: now,
    });
    db.claims = [d, ...db.claims];
    emit("claim.created", "claim", d.id, { status: d.status, shipment_id: d.shipment_id, policy_id: d.policy_id });
    return d;
  });
}

export function updateClaim(id: string, body: ClaimUpdate, ifMatch?: string): ClaimDetail {
  need("trade:write", "Your role can't edit claims.");
  const c = row(id);
  checkVersion(c, ifMatch);
  if (c.archived_at) archivedRefusal("claim");
  if (!canEdit(c)) refuse("not_editable", "A settled, rejected or withdrawn claim can't be edited.");
  if (body.agreed !== undefined && c.status === "agreed") refuse("reopen_to_change", "Move the claim back to negotiation to change the agreed amount.");
  if (body.claimed !== undefined && c.status !== "draft" && c.status !== "lodged") refuse("claimed_locked", "The amount claimed is fixed once the survey or negotiation started.");
  const patch = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Partial<ClaimDetail>;
  const merged = { ...c, ...patch } as ClaimDetail;
  const issues = validateClaim(merged, todayIso());
  if (issues.length) claimInvalid(issues);
  for (const k of ["assessed", "agreed"] as const) {
    const m = merged[k];
    if (m && m.currency !== merged.claimed.currency) invalid([{ field: `${k}.currency`, code: "currency_mismatch", msg: "Use the claim's currency." }]);
  }
  if (body.policy_id !== undefined) merged.policy_no = checkPolicy(merged);
  if (merged.survey?.report_evidence_id && !merged.evidence.some((e) => e.id === merged.survey?.report_evidence_id)) {
    invalid([{ field: "survey.report_evidence_id", code: "evidence_not_found", msg: "Attach the report to the claim first." }]);
  }
  if (merged.survey?.assessed_loss && !body.assessed) merged.assessed = merged.survey.assessed_loss;
  const changed = Object.keys(patch);
  const event = body.survey !== undefined ? ev("survey", null, null, body.survey?.surveyor ?? null) : ev("edit", null, null, changed.join(", "));
  return save({ ...merged, id, version: c.version + 1, events: [...c.events, event] }, "claim.updated", { fields: changed });
}

export function archiveClaim(id: string, ifMatch?: string): void {
  need("trade:write", "Your role can't archive claims.");
  const c = row(id);
  checkVersion(c, ifMatch);
  if (c.archived_at) return;
  if (archiveRefusal(c)) refuse("withdraw_first", "Withdraw the claim before archiving it.");
  const dependents: Dependent[] = [];
  if (c.settlement?.credit_note_id) dependents.push({ subject_type: "invoice_note", label: "Credit note", count: 1, refs: [c.settlement.credit_note_ref ?? c.settlement.credit_note_id] });
  if (c.recoveries.length) dependents.push({ subject_type: "claim_recovery", label: "Recoveries", count: c.recoveries.length, refs: c.recoveries.map((r) => r.reference ?? r.from_name) });
  if (dependents.length) hasDependents("The claim's credit note or recoveries still point to it.", dependents);
  db.claims = db.claims.map((x) => (x.id === id ? { ...x, archived_at: nowIso(), version: x.version + 1, updated_at: nowIso() } : x));
  emit("claim.archived", "claim", id, { policy_id: c.policy_id });
}

/** Codes that are about the machine (409); the rest are about missing data (422). */
const MACHINE_CODES: ReadonlySet<TransitionIssueCode> = new Set(["not_allowed", "settlement_pending", "time_barred"]);

export function transitionClaim(id: string, body: ClaimTransition, ifMatch?: string): ClaimDetail {
  need("trade:write", "Your role can't move claims.");
  const c = row(id);
  checkVersion(c, ifMatch);
  if (c.archived_at) archivedRefusal("claim");
  const issues = transitionIssues(c, body, todayIso());
  const machine = issues.find((i) => MACHINE_CODES.has(i.code));
  if (machine) refuse(machine.code, TRANSITION_ISSUE_TEXT[machine.code], { from: c.status, to: body.to });
  if (issues.length) invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: TRANSITION_ISSUE_TEXT[i.code] })));
  const reason = body.reason?.trim() || null;
  const next: ClaimDetail = {
    ...c,
    status: body.to,
    version: c.version + 1,
    notified_on: body.to === "lodged" && !c.notified_on ? todayIso() : c.notified_on,
    rejection_reason: body.to === "rejected" ? reason : c.rejection_reason,
    withdrawal_reason: body.to === "withdrawn" ? reason : c.withdrawal_reason,
    // Going back to negotiation from "agreed" clears a proposed (not yet approved) settlement.
    settlement: body.to === "negotiating" && c.status === "agreed" ? null : c.settlement,
    events: [...c.events, ev("status", c.status, body.to, reason)],
  };
  return save(next, "claim.status_changed", { from: c.status, to: body.to });
}

export function settleClaim(id: string, body: SettlementInput, ifMatch?: string): ClaimDetail {
  need("claims:settle", "Only an owner or a finance person records settlements.");
  const c = row(id);
  checkVersion(c, ifMatch);
  if (c.archived_at) archivedRefusal("claim");
  const issues = settlementIssues(c, body, todayIso());
  const state = issues.find((i) => i.code === "not_agreed" || i.code === "already_settled");
  if (state) refuse(state.code, SETTLEMENT_ISSUE_TEXT[state.code]);
  if (c.settlement?.approval.status === "pending") refuse("settlement_pending", TRANSITION_ISSUE_TEXT.settlement_pending);
  if (issues.length) invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: SETTLEMENT_ISSUE_TEXT[i.code] })));
  const actor = actingAs();
  const needsApproval = settlementNeedsApproval(body.method);
  const creditNote = body.method === "credit_note" ? { id: newId(), ref: `CN-${new Date().getUTCFullYear()}-${String(40 + db.seq).padStart(4, "0")}` } : null;
  const settlement = {
    method: body.method,
    amount: money(body.amount.amount, body.amount.currency),
    settled_on: body.settled_on,
    reference: body.reference ?? creditNote?.ref ?? null,
    credit_note_id: creditNote?.id ?? null,
    credit_note_ref: creditNote?.ref ?? null,
    note: body.note ?? null,
    proposed_by_name: actor.name,
    proposed_at: nowIso(),
    approval: { status: needsApproval ? ("pending" as const) : ("not_needed" as const), by_name: null, at: null, reason: null },
  };
  const next: ClaimDetail = needsApproval
    ? { ...c, settlement, version: c.version + 1, events: [...c.events, ev("settlement", null, null, "Payout proposed; waiting for a second approval.")] }
    : { ...c, settlement, status: "settled", settled: settlement.amount, version: c.version + 1, events: [...c.events, ev("settlement", "agreed", "settled", settlement.reference)] };
  return save(next, needsApproval ? "claim.settlement_proposed" : "claim.settled", { method: body.method });
}

export function decideSettlement(id: string, body: SettlementDecision, ifMatch?: string): ClaimDetail {
  need("claims:settle", "Only an owner or a finance person approves payouts.");
  const c = row(id);
  checkVersion(c, ifMatch);
  const actor = actingAs();
  const refusal = settlementApprovalRefusal(c, actor.name, body.decision, body.reason);
  if (refusal === "reason_required") invalid([{ field: "reason", code: refusal, msg: APPROVAL_REFUSAL_TEXT[refusal] }]);
  if (refusal) refuse(refusal, APPROVAL_REFUSAL_TEXT[refusal]);
  const s = c.settlement!;
  if (body.decision === "reject") {
    return save(
      { ...c, settlement: null, version: c.version + 1, events: [...c.events, ev("settlement", null, null, `Payout rejected: ${body.reason?.trim()}`)] },
      "claim.settlement_rejected",
    );
  }
  const approved = { ...s, approval: { status: "approved" as const, by_name: actor.name, at: nowIso(), reason: body.reason ?? null } };
  return save(
    { ...c, settlement: approved, status: "settled", settled: s.amount, version: c.version + 1, events: [...c.events, ev("settlement", "agreed", "settled", `Payout approved by ${actor.name}.`)] },
    "claim.settled",
    { method: s.method },
  );
}

export function addRecovery(id: string, body: RecoveryInput, key?: string): ClaimDetail {
  need("claims:settle", "Only an owner or a finance person records recoveries.");
  return db.idem.run(key, () => {
    const c = row(id);
    if (c.archived_at) archivedRefusal("claim");
    const issues = recoveryIssues(c, body, todayIso());
    if (issues.some((i) => i.code === "not_recoverable_yet")) refuse("not_recoverable_yet", RECOVERY_ISSUE_TEXT.not_recoverable_yet);
    if (issues.length) invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: RECOVERY_ISSUE_TEXT[i.code] })));
    const rec = { id: newId(), source: body.source, from_name: body.from_name.trim(), amount: money(body.amount.amount, body.amount.currency), received_on: body.received_on, reference: body.reference ?? null };
    return save({ ...c, recoveries: [...c.recoveries, rec], version: c.version + 1, events: [...c.events, ev("recovery", null, null, `${rec.amount.currency} ${rec.amount.amount} from ${rec.from_name}`)] }, "claim.recovery_added");
  });
}

export function addEvidence(id: string, body: EvidenceInput, key?: string): ClaimDetail {
  need("trade:write", "Your role can't add evidence.");
  return db.idem.run(key, () => {
    const c = row(id);
    if (c.archived_at) archivedRefusal("claim");
    if (!body.file?.name) invalid([{ field: "file", code: "file_required", msg: "Choose a file." }]);
    if (body.file.size > EVIDENCE_MAX_BYTES) invalid([{ field: "file", code: "file_too_large", msg: "Files are up to 25 MB." }]);
    if (body.file.type && !EVIDENCE_TYPES.includes(body.file.type)) invalid([{ field: "file", code: "file_type", msg: "Upload a PDF, a photo, a spreadsheet, a document or an email." }]);
    const actor = actingAs();
    const item = { id: newId(), kind: body.kind, file_name: body.file.name, size_bytes: body.file.size, content_type: body.file.type || "application/octet-stream", note: body.note ?? null, uploaded_at: nowIso(), uploaded_by_name: actor.name };
    return save({ ...c, evidence: [...c.evidence, item], version: c.version + 1, events: [...c.events, ev("evidence", null, null, item.file_name)] }, "claim.evidence_added");
  });
}

export function removeEvidence(id: string, evidenceId: string): ClaimDetail {
  need("trade:write", "Your role can't remove evidence.");
  const c = row(id);
  if (c.archived_at) archivedRefusal("claim");
  if (!c.evidence.some((e) => e.id === evidenceId)) notFound("Evidence");
  if (c.status !== "draft") refuse("evidence_locked", "Evidence is part of the record once the claim is lodged. Add a corrected file instead.");
  if (c.survey?.report_evidence_id === evidenceId) refuse("in_use", "This file is the survey report.");
  return save({ ...c, evidence: c.evidence.filter((e) => e.id !== evidenceId), version: c.version + 1 }, "claim.evidence_removed");
}
