/**
 * The risk mock backend: in-memory screenings, matches, policies and declarations seeded from fixtures, enforcing
 * the backend's rules — permissions per role (screening:decide for owner/finance; settings:manage for policies;
 * trade:write for declarations), 422 validation, 409 state guards and has_dependents, 412/428 versions,
 * idempotent creates, and stream events so open screens refresh.
 *
 * Synchronous on purpose: the adapter adds latency and copies; tests call these directly.
 */
import type { Dependent } from "@/lib/api/core/errors";
import { add as addDec, money, sub as subDec } from "../decimal";
import {
  declarationFigures,
  declarationTransitionRefusal,
  DECLARATION_ISSUE_TEXT,
  DECLARATION_REFUSAL_TEXT,
  isLateDeclaration,
  policyStatus,
  POLICY_ISSUE_TEXT,
  validateDeclaration,
  validatePolicy,
} from "../logic/insurance";
import { scoreNames, scoreString } from "../logic/matcher";
import { DECIDE_ISSUE_TEXT, rollup, sortMatches, validateDecision } from "../logic/screening";
import {
  actingAs,
  archivedRefusal,
  checkVersion,
  createIdempotency,
  emit,
  fail,
  hasDependents,
  invalid,
  matches as textMatches,
  need,
  newId,
  notFound,
  nowIso,
  pageOf,
  refuse,
  todayIso,
} from "../mock-kit";
import type {
  DeclarationCreate,
  DeclarationFilters,
  DeclarationTransition,
  DeclarationUpdate,
  InsuranceDeclaration,
  InsurancePolicy,
  MatchDecide,
  Page,
  PolicyCreate,
  PolicyFilters,
  PolicyUpdate,
  Screening,
  ScreeningDetail,
  ScreeningFilters,
  ScreeningList,
  ScreeningMatch,
  ScreeningRun,
} from "../types";
import { declarationsSeed, ENTRIES, entryFor, listsSeed, policiesSeed, screeningsSeed } from "./fixtures";
import { partyById } from "./world";

/* ---------------- state ---------------- */

function build() {
  const { screenings, matches } = screeningsSeed();
  const policies = policiesSeed();
  return {
    lists: listsSeed(),
    screenings,
    matches,
    policies,
    declarations: declarationsSeed(policies),
    idem: createIdempotency(),
    declSeq: 400,
  };
}

let db = build();

/** Other mocks (claims) tell the policy how many open claims use it. */
let openClaimsCounter: (policyId: string) => number = () => 0;
export function registerPolicyClaimsCounter(fn: (policyId: string) => number): void {
  openClaimsCounter = fn;
}

/** Back to the fixtures (tests, "Reset demo"). */
export function resetRiskMock(): void {
  db = build();
}

/* ---------------- screening ---------------- */

export function listScreeningLists(): ScreeningList[] {
  need("master:read");
  return db.lists;
}

function filterScreenings(f: ScreeningFilters): Screening[] {
  return db.screenings
    .filter((s) => !f.status || s.status === f.status)
    .filter((s) => !f.party_id || s.party_id === f.party_id)
    .filter((s) => !f.trigger || s.trigger === f.trigger)
    .filter((s) => !f.list || s.lists.some((l) => l.code === f.list))
    .filter((s) => !f.has_pending || s.pending_count > 0)
    .filter((s) => !f.from || s.screened_at.slice(0, 10) >= f.from)
    .filter((s) => !f.to || s.screened_at.slice(0, 10) <= f.to)
    .filter((s) => textMatches(f.q, s.party_name, s.context?.ref, ...db.matches.filter((m) => m.screening_id === s.id).map((m) => m.entry.primary_name)))
    .sort((a, b) => b.screened_at.localeCompare(a.screened_at));
}

export function listScreenings(filters: ScreeningFilters = {}, opts: { cursor?: string | null; limit?: number } = {}): Page<Screening> {
  need("master:read");
  return pageOf(filterScreenings(filters), opts.cursor, opts.limit);
}

export function getScreening(id: string): ScreeningDetail {
  need("master:read");
  const s = db.screenings.find((x) => x.id === id) ?? notFound("Screening");
  return { ...s, matches: sortMatches(db.matches.filter((m) => m.screening_id === id)) };
}

export function listPartyScreenings(partyId: string): Screening[] {
  need("master:read");
  if (!partyById(partyId)) notFound("Party");
  return filterScreenings({ party_id: partyId });
}

/** Screen a party's names against every current list with the deterministic matcher (as the API does). */
export function runScreening(partyId: string, body: ScreeningRun = {}, key?: string): ScreeningDetail {
  need("master:write", "Your role can't screen parties.");
  const party = partyById(partyId) ?? notFound("Party");
  return db.idem.run(key, () => {
    const actor = actingAs();
    const id = newId();
    const names = [party.name, ...(party.former_names ?? [])];
    const lists = db.lists.map((l) => ({ code: l.code, version_label: l.current_version?.label ?? "" }));
    const found: ScreeningMatch[] = [];
    for (const seed of ENTRIES) {
      let best: { score: number; type: ScreeningMatch["match_type"]; nameIndex: number; screened: string } | null = null;
      seed.names.forEach((n, nameIndex) => {
        for (const screened of names) {
          const sc = scoreNames(screened, n.name, n.strength ?? "strong");
          if (sc.match_type && (!best || sc.value > best.score)) best = { score: sc.value, type: sc.match_type, nameIndex, screened };
        }
      });
      if (!best) continue;
      const b = best as { score: number; type: ScreeningMatch["match_type"]; nameIndex: number; screened: string };
      // A match the person already cleared on the same entry and list version stays cleared (no re-asking).
      const version = lists.find((l) => l.code === seed.list_code)?.version_label;
      const prior = db.matches.find((m) => m.party_id === partyId && m.entry.entry_id === seed.entry_id && m.status !== "pending" && m.entry.list_version_label === version);
      found.push({
        id: newId(),
        screening_id: id,
        party_id: partyId,
        name_screened: b.screened,
        entry: entryFor(seed, b.nameIndex, version),
        score: scoreString(b.score),
        match_type: b.type,
        status: prior?.status ?? "pending",
        decided_by: prior?.decided_by ?? null,
        decided_by_name: prior?.decided_by_name ?? null,
        decided_at: prior?.decided_at ?? null,
        reason: prior?.reason ?? null,
        version: 1,
      });
    }
    const trigger: Screening["trigger"] = body.context?.subject_type === "sales_order" ? "order_confirmation" : body.context ? "document_finalization" : "manual";
    const screening: Screening = {
      id,
      party_id: partyId,
      party_name: party.name,
      party_country: party.country,
      names_screened: names,
      lists,
      trigger,
      context: body.context ?? null,
      ...rollup(found),
      screened_at: nowIso(),
      screened_by: actor.id,
      screened_by_name: actor.name,
    };
    db.screenings = [screening, ...db.screenings];
    db.matches = [...found, ...db.matches];
    emit("screening.completed", "screening", id, { party_id: partyId, status: screening.status, pending_count: screening.pending_count });
    return { ...screening, matches: sortMatches(found) };
  });
}

export function decideMatch(matchId: string, body: MatchDecide, ifMatch?: string): ScreeningMatch {
  need("screening:decide", "Only an owner or a finance person can decide a screening match.");
  const match = db.matches.find((m) => m.id === matchId) ?? notFound("Screening match");
  checkVersion(match, ifMatch);
  const issues = validateDecision(match, body);
  if (issues.some((i) => i.code === "already_decided")) refuse("already_decided", DECIDE_ISSUE_TEXT.already_decided);
  if (issues.length) invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: DECIDE_ISSUE_TEXT[i.code] })));
  const actor = actingAs();
  const next: ScreeningMatch = { ...match, status: body.decision, reason: body.reason.trim(), decided_by: actor.id, decided_by_name: actor.name, decided_at: nowIso(), version: match.version + 1 };
  db.matches = db.matches.map((m) => (m.id === matchId ? next : m));
  db.screenings = db.screenings.map((s) => (s.id === match.screening_id ? { ...s, ...rollup(db.matches.filter((m) => m.screening_id === s.id)) } : s));
  emit("screening_match.decided", "screening_match", matchId, { screening_id: match.screening_id, party_id: match.party_id, decision: body.decision });
  return next;
}

/** Whether a party's records are held now (an undecided match). Other mocks call this for 409 screening_unresolved. */
export function isPartyHeld(partyId: string): boolean {
  return db.matches.some((m) => m.party_id === partyId && m.status === "pending");
}

/* ---------------- policies ---------------- */

function withUsage(p: InsurancePolicy): InsurancePolicy {
  const live = db.declarations.filter((d) => d.policy_id === p.id && (d.status === "declared" || d.status === "certified"));
  return {
    ...p,
    status: policyStatus(p),
    declared_total: money(addDec(live.map((d) => d.insured_value.amount), 8), p.currency),
    declarations_count: db.declarations.filter((d) => d.policy_id === p.id && d.status !== "cancelled").length,
    open_claims_count: openClaimsCounter(p.id),
  };
}

function policyRow(id: string): InsurancePolicy {
  const p = db.policies.find((x) => x.id === id) ?? notFound("Insurance policy");
  return withUsage(p);
}

export function listPolicies(filters: PolicyFilters = {}, opts: { cursor?: string | null; limit?: number } = {}): Page<InsurancePolicy> {
  need("trade:read");
  if (filters.include_archived) need("records:archived", "Only owners and admins can see archived records.");
  const rows = db.policies
    .filter((p) => filters.include_archived || !p.archived_at)
    .map(withUsage)
    .filter((p) => !filters.kind || p.kind === filters.kind)
    .filter((p) => !filters.status || p.status === filters.status)
    .filter((p) => textMatches(filters.q, p.policy_no, p.insurer_name, p.broker_name))
    .sort((a, b) => (a.status === "expired" ? 1 : 0) - (b.status === "expired" ? 1 : 0) || b.valid_to.localeCompare(a.valid_to));
  return pageOf(rows, opts.cursor, opts.limit);
}

export function getPolicy(id: string): InsurancePolicy {
  need("trade:read");
  return policyRow(id);
}

function policyInvalid(issues: ReturnType<typeof validatePolicy>): never {
  return invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: POLICY_ISSUE_TEXT[i.code] })));
}

export function createPolicy(body: PolicyCreate, key?: string): InsurancePolicy {
  need("settings:manage", "Only owners and admins manage insurance policies.");
  return db.idem.run(key, () => {
    const issues = validatePolicy(body);
    if (issues.length) policyInvalid(issues);
    if (db.policies.some((p) => !p.archived_at && p.policy_no.trim().toLowerCase() === body.policy_no.trim().toLowerCase())) {
      refuse("duplicate_policy_no", `Policy ${body.policy_no} is already recorded.`);
    }
    const now = nowIso();
    const row: InsurancePolicy = {
      id: newId(),
      kind: body.kind,
      policy_no: body.policy_no.trim(),
      insurer_party_id: body.insurer_party_id ?? null,
      insurer_name: body.insurer_name.trim(),
      broker_name: body.broker_name ?? null,
      currency: body.currency,
      valid_from: body.valid_from,
      valid_to: body.valid_to,
      status: "active",
      marine: body.kind === "credit" ? null : (body.marine ?? null),
      credit: body.kind === "credit" && body.credit ? { ...body.credit, buyer_limits: (body.credit.buyer_limits ?? []).map((b) => ({ ...b, id: newId() })) } : null,
      notes: body.notes ?? null,
      declared_total: money("0", body.currency),
      declarations_count: 0,
      open_claims_count: 0,
      version: 1,
      archived_at: null,
      created_at: now,
      updated_at: now,
    };
    db.policies = [row, ...db.policies];
    emit("insurance_policy.created", "insurance_policy", row.id);
    return withUsage(row);
  });
}

export function updatePolicy(id: string, body: PolicyUpdate, ifMatch?: string): InsurancePolicy {
  need("settings:manage", "Only owners and admins manage insurance policies.");
  const p = db.policies.find((x) => x.id === id) ?? notFound("Insurance policy");
  checkVersion(p, ifMatch);
  if (p.archived_at) archivedRefusal("policy");
  const merged = { ...p, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) } as InsurancePolicy;
  const issues = validatePolicy({ ...merged, credit: merged.credit ? { ...merged.credit, buyer_limits: merged.credit.buyer_limits } : null });
  if (issues.length) policyInvalid(issues);
  if (merged.currency !== p.currency && db.declarations.some((d) => d.policy_id === id && d.status !== "cancelled")) {
    refuse("currency_locked", "The currency can't change once shipments are declared under the policy.");
  }
  const next: InsurancePolicy = { ...merged, id, kind: p.kind, version: p.version + 1, updated_at: nowIso() };
  db.policies = db.policies.map((x) => (x.id === id ? next : x));
  emit("insurance_policy.updated", "insurance_policy", id);
  return withUsage(next);
}

export function archivePolicy(id: string, ifMatch?: string): void {
  need("settings:manage", "Only owners and admins manage insurance policies.");
  const p = db.policies.find((x) => x.id === id) ?? notFound("Insurance policy");
  checkVersion(p, ifMatch);
  if (p.archived_at) return;
  const live = db.declarations.filter((d) => d.policy_id === id && (d.status === "draft" || d.status === "declared"));
  const claims = openClaimsCounter(id);
  const dependents: Dependent[] = [];
  if (live.length) dependents.push({ subject_type: "insurance_declaration", label: "Open declarations", count: live.length, refs: live.map((d) => d.ref) });
  if (claims) dependents.push({ subject_type: "claim", label: "Open claims", count: claims, refs: [] });
  if (dependents.length) hasDependents("This policy still covers open declarations or claims.", dependents);
  db.policies = db.policies.map((x) => (x.id === id ? { ...x, archived_at: nowIso(), version: x.version + 1, updated_at: nowIso() } : x));
  emit("insurance_policy.archived", "insurance_policy", id);
}

/* ---------------- declarations ---------------- */

export function listDeclarations(filters: DeclarationFilters = {}, opts: { cursor?: string | null; limit?: number } = {}): Page<InsuranceDeclaration> {
  need("trade:read");
  const rows = db.declarations
    .filter((d) => !d.archived_at)
    .filter((d) => !filters.policy_id || d.policy_id === filters.policy_id)
    .filter((d) => !filters.shipment_id || d.shipment_id === filters.shipment_id)
    .filter((d) => !filters.status || d.status === filters.status)
    .filter((d) => textMatches(filters.q, d.ref, d.shipment_ref, d.buyer_name, d.certificate_no, d.destination))
    .sort((a, b) => b.departure_date.localeCompare(a.departure_date));
  return pageOf(rows, opts.cursor, opts.limit);
}

export function getDeclaration(id: string): InsuranceDeclaration {
  need("trade:read");
  return db.declarations.find((d) => d.id === id) ?? notFound("Declaration");
}

function checkDeclaration(policy: InsurancePolicy, input: DeclarationCreate, excludeId?: string): void {
  const usage = withUsage(policy);
  const self = excludeId ? db.declarations.find((d) => d.id === excludeId) : undefined;
  const selfCounted = self && (self.status === "declared" || self.status === "certified") ? self.insured_value.amount : "0";
  const declaredTotal = money(subDec(usage.declared_total.amount, selfCounted, 8), policy.currency);
  const alreadyDeclared = db.declarations.some((d) => d.id !== excludeId && d.policy_id === policy.id && d.shipment_id === input.shipment_id && d.status !== "cancelled" && !d.archived_at);
  const issues = validateDeclaration(policy, input, { declaredTotal, alreadyDeclared });
  if (issues.length) invalid(issues.map((i) => ({ field: i.field, code: i.code, msg: DECLARATION_ISSUE_TEXT[i.code] })));
}

export function createDeclaration(body: DeclarationCreate, key?: string): InsuranceDeclaration {
  need("trade:write", "Your role can't declare shipments.");
  return db.idem.run(key, () => {
    const policy = db.policies.find((p) => p.id === body.policy_id) ?? notFound("Insurance policy");
    checkDeclaration(policy, body);
    db.declSeq += 1;
    const now = nowIso();
    const row: InsuranceDeclaration = {
      id: newId(),
      ref: `DEC-2026-${String(db.declSeq).padStart(4, "0")}`,
      policy_id: policy.id,
      policy_no: policy.policy_no,
      shipment_id: body.shipment_id,
      shipment_ref: body.shipment_ref,
      buyer_name: body.buyer_name,
      origin: body.origin,
      destination: body.destination,
      mode: body.mode,
      departure_date: body.departure_date,
      goods_description: body.goods_description.trim(),
      incoterm: body.incoterm.toUpperCase(),
      invoice_value: body.invoice_value,
      freight: body.freight ?? null,
      ...declarationFigures(policy, body),
      status: "draft",
      certificate_no: null,
      declared_at: null,
      declared_by_name: null,
      late: false,
      cancel_reason: null,
      version: 1,
      archived_at: null,
      created_at: now,
      updated_at: now,
    };
    db.declarations = [row, ...db.declarations];
    emit("insurance_declaration.created", "insurance_declaration", row.id, { shipment_id: row.shipment_id, policy_id: row.policy_id });
    return row;
  });
}

function declarationRow(id: string): InsuranceDeclaration {
  return db.declarations.find((d) => d.id === id) ?? notFound("Declaration");
}

function saveDeclaration(next: InsuranceDeclaration, event: string): InsuranceDeclaration {
  db.declarations = db.declarations.map((d) => (d.id === next.id ? next : d));
  emit(event, "insurance_declaration", next.id, { shipment_id: next.shipment_id, policy_id: next.policy_id, status: next.status });
  return next;
}

export function updateDeclaration(id: string, body: DeclarationUpdate, ifMatch?: string): InsuranceDeclaration {
  need("trade:write", "Your role can't declare shipments.");
  const d = declarationRow(id);
  checkVersion(d, ifMatch);
  if (d.archived_at) archivedRefusal("declaration");
  if (d.status !== "draft") refuse("not_editable", "Only a draft declaration can be edited. Cancel it and declare again.");
  const policy = db.policies.find((p) => p.id === d.policy_id) ?? notFound("Insurance policy");
  const merged = { ...d, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) } as InsuranceDeclaration;
  const input: DeclarationCreate = { ...merged, uplift_pct: body.uplift_pct ?? d.uplift_pct };
  checkDeclaration(policy, input, id);
  return saveDeclaration({ ...merged, ...declarationFigures(policy, input), version: d.version + 1, updated_at: nowIso() }, "insurance_declaration.updated");
}

export function archiveDeclaration(id: string, ifMatch?: string): void {
  need("trade:write", "Your role can't declare shipments.");
  const d = declarationRow(id);
  checkVersion(d, ifMatch);
  if (d.status !== "draft") refuse("cancel_instead", "A declared shipment is cancelled, not deleted, so the insurer's record matches ours.");
  saveDeclaration({ ...d, archived_at: nowIso(), version: d.version + 1, updated_at: nowIso() }, "insurance_declaration.archived");
}

export function transitionDeclaration(id: string, body: DeclarationTransition, ifMatch?: string): InsuranceDeclaration {
  need("trade:write", "Your role can't declare shipments.");
  const d = declarationRow(id);
  checkVersion(d, ifMatch);
  if (d.archived_at) archivedRefusal("declaration");
  const refusal = declarationTransitionRefusal(d, body, todayIso());
  if (refusal === "certificate_required") invalid([{ field: "certificate_no", code: refusal, msg: DECLARATION_REFUSAL_TEXT[refusal] }]);
  if (refusal === "reason_required") invalid([{ field: "reason", code: refusal, msg: DECLARATION_REFUSAL_TEXT[refusal] }]);
  if (refusal) refuse(refusal, DECLARATION_REFUSAL_TEXT[refusal], { from: d.status, to: body.to });
  const actor = actingAs();
  const base = { ...d, version: d.version + 1, updated_at: nowIso() };
  if (body.to === "declared") {
    const policy = db.policies.find((p) => p.id === d.policy_id) ?? notFound("Insurance policy");
    if (policyStatus(policy) === "expired" || policy.archived_at) refuse("policy_inactive", "The policy has expired or is archived.");
    checkDeclaration(policy, { ...d, uplift_pct: d.uplift_pct }, id);
    const late = isLateDeclaration(d.departure_date, policy.marine?.declare_within_days ?? 0, todayIso());
    return saveDeclaration({ ...base, status: "declared", declared_at: nowIso(), declared_by_name: actor.name, late }, "insurance_declaration.declared");
  }
  if (body.to === "certified") return saveDeclaration({ ...base, status: "certified", certificate_no: body.certificate_no.trim() }, "insurance_declaration.certified");
  if (body.to === "cancelled") return saveDeclaration({ ...base, status: "cancelled", cancel_reason: body.reason.trim() }, "insurance_declaration.cancelled");
  return fail(422, "Unknown state", "Unknown target state.");
}

/** Policy lookups other mocks need (claims: deductible, insured value; credit limits). */
export function policySnapshot(id: string): InsurancePolicy | null {
  const p = db.policies.find((x) => x.id === id);
  return p ? withUsage(p) : null;
}

export function declarationForShipment(shipmentId: string): InsuranceDeclaration | null {
  return db.declarations.find((d) => d.shipment_id === shipmentId && d.status !== "cancelled" && !d.archived_at) ?? null;
}
