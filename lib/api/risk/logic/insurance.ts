/**
 * Insurance rules and calculators (INS-01, and the claims screens): policy status, the CIF/CIP value an insured
 * value builds on, insured value with uplift, premium, the declaration guards of an open cover, marine payout
 * after the deductible, credit-insurance indemnity and buyer-limit checks. Exact decimals throughout.
 */
import type { Money } from "@/lib/api/core/types";
import { add, compare, div, fixed, isPositive, minorUnits, money, mul, pctOf, sub, toUnits, withUplift } from "../decimal";
import type {
  BuyerLimit,
  CreditTerms,
  DeclarationCreate,
  DeclarationStatus,
  DeclarationTransition,
  Deductible,
  InsuranceDeclaration,
  InsurancePolicy,
  PolicyCreate,
  PolicyStatus,
} from "../types";

const DAY = 86_400_000;

const dateOnly = (iso: string) => iso.slice(0, 10);
export const addDays = (isoDate: string, days: number) => new Date(new Date(`${dateOnly(isoDate)}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (fromIso: string, toIso: string) => Math.round((new Date(`${dateOnly(toIso)}T00:00:00Z`).getTime() - new Date(`${dateOnly(fromIso)}T00:00:00Z`).getTime()) / DAY);

/* ---------------- policy status ---------------- */

export const EXPIRING_DAYS = 30;

export function policyStatus(p: Pick<InsurancePolicy, "valid_from" | "valid_to">, today: string = new Date().toISOString().slice(0, 10)): PolicyStatus {
  if (today < p.valid_from) return "upcoming";
  if (today > p.valid_to) return "expired";
  return daysBetween(today, p.valid_to) <= EXPIRING_DAYS ? "expiring" : "active";
}

/* ---------------- Incoterms → insurable value ---------------- */

/** Which costs the invoice value already includes, by Incoterm 2020. */
export type IncotermBasis = "excludes_freight" | "includes_freight" | "includes_insurance";

const EXCLUDES = new Set(["EXW", "FCA", "FAS", "FOB"]);
const FREIGHT_ONLY = new Set(["CFR", "CPT"]);

export function incotermBasis(incoterm: string): IncotermBasis {
  const code = incoterm.trim().toUpperCase();
  if (EXCLUDES.has(code)) return "excludes_freight";
  if (FREIGHT_ONLY.has(code)) return "includes_freight";
  return "includes_insurance"; // CIF, CIP, DAP, DPU, DDP
}

/**
 * The CIF/CIP value an insured value builds on, from the invoice value. When the Incoterm doesn't include
 * insurance, the premium is part of CIF itself, so CIF = (cost + freight) / (1 − rate × (1 + uplift)):
 *   FOB 100 000 + freight 4 000 at 0.075 % with 10 % uplift → 104 085.87.
 */
export function cifValue(input: { incoterm: string; invoice: Money; freight?: Money | null; ratePct: string; upliftPct: string }): Money {
  const { invoice, freight } = input;
  const basis = incotermBasis(input.incoterm);
  if (basis === "includes_insurance") return money(invoice.amount, invoice.currency);
  let base = invoice.amount;
  if (basis === "excludes_freight") {
    if (!freight) throw new Error("Freight is needed for this Incoterm");
    if (freight.currency !== invoice.currency) throw new Error(`Cannot add ${freight.currency} freight to ${invoice.currency}`);
    base = add([invoice.amount, freight.amount], 8);
  }
  // 1 − rate% × (100 + uplift%) / 10 000
  const loading = div(mul(input.ratePct, add(["100", input.upliftPct], 8), 8), "10000", 8);
  const denominator = sub("1", loading, 8);
  return money(div(base, denominator, 8), invoice.currency);
}

export function insuredValue(cif: Money, upliftPct: string): Money {
  return money(withUplift(cif.amount, upliftPct, 8), cif.currency);
}

/** Premium = insured value × rate, never below the policy's minimum premium. */
export function premium(insured: Money, ratePct: string, minPremium?: Money | null): Money {
  const p = money(pctOf(insured.amount, ratePct, 8), insured.currency);
  if (minPremium && minPremium.currency === p.currency && compare(minPremium.amount, p.amount) > 0) return money(minPremium.amount, p.currency);
  return p;
}

/** All three figures for a declaration, as the server computes them. */
export function declarationFigures(policy: Pick<InsurancePolicy, "marine">, input: Pick<DeclarationCreate, "incoterm" | "invoice_value" | "freight" | "uplift_pct">) {
  const terms = policy.marine;
  if (!terms) throw new Error("Not a marine policy");
  const upliftPct = input.uplift_pct ?? terms.uplift_pct;
  const cif = cifValue({ incoterm: input.incoterm, invoice: input.invoice_value, freight: input.freight, ratePct: terms.rate_pct, upliftPct });
  const insured = insuredValue(cif, upliftPct);
  return { cif_value: cif, uplift_pct: fixed(upliftPct, 2), insured_value: insured, rate_pct: terms.rate_pct, premium: premium(insured, terms.rate_pct, terms.min_premium) };
}

/* ---------------- declaration guards ---------------- */

export type DeclarationIssueCode =
  | "policy_not_open"
  | "policy_archived"
  | "outside_validity"
  | "mode_not_covered"
  | "currency_mismatch"
  | "invoice_value_required"
  | "freight_required"
  | "over_shipment_limit"
  | "over_annual_limit"
  | "shipment_already_declared"
  | "goods_required"
  | "uplift_out_of_range";

export interface DeclarationIssue {
  field: string;
  code: DeclarationIssueCode;
}

/**
 * What a declaration under `policy` must satisfy. `declaredTotal` is the policy's usage without this declaration;
 * `alreadyDeclared` is whether the shipment has a live declaration under the policy already.
 */
export function validateDeclaration(
  policy: Pick<InsurancePolicy, "kind" | "currency" | "valid_from" | "valid_to" | "marine" | "archived_at">,
  input: Partial<DeclarationCreate>,
  ctx: { declaredTotal?: Money; alreadyDeclared?: boolean } = {},
): DeclarationIssue[] {
  const out: DeclarationIssue[] = [];
  if (policy.kind !== "marine_open" || !policy.marine) return [{ field: "policy_id", code: "policy_not_open" }];
  if (policy.archived_at) return [{ field: "policy_id", code: "policy_archived" }];
  const terms = policy.marine;
  if (ctx.alreadyDeclared) out.push({ field: "shipment_id", code: "shipment_already_declared" });
  if (!input.goods_description?.trim()) out.push({ field: "goods_description", code: "goods_required" });
  if (input.departure_date && (input.departure_date < policy.valid_from || input.departure_date > policy.valid_to)) out.push({ field: "departure_date", code: "outside_validity" });
  if (input.mode && !terms.modes.includes(input.mode)) out.push({ field: "mode", code: "mode_not_covered" });
  if (input.uplift_pct != null && (compare(input.uplift_pct, "0") < 0 || compare(input.uplift_pct, "100") > 0)) out.push({ field: "uplift_pct", code: "uplift_out_of_range" });
  const inv = input.invoice_value;
  if (!inv || !isPositiveSafe(inv.amount)) {
    out.push({ field: "invoice_value.amount", code: "invoice_value_required" });
    return out;
  }
  if (inv.currency !== policy.currency || (input.freight && input.freight.currency !== policy.currency)) {
    out.push({ field: "invoice_value.currency", code: "currency_mismatch" });
    return out;
  }
  if (input.incoterm && incotermBasis(input.incoterm) === "excludes_freight" && !input.freight) {
    out.push({ field: "freight.amount", code: "freight_required" });
    return out;
  }
  if (!input.incoterm) return out;
  const { insured_value } = declarationFigures(policy, { incoterm: input.incoterm, invoice_value: inv, freight: input.freight ?? null, uplift_pct: input.uplift_pct ?? null });
  if (compare(insured_value.amount, terms.per_shipment_limit.amount) > 0) out.push({ field: "invoice_value.amount", code: "over_shipment_limit" });
  if (terms.annual_limit && ctx.declaredTotal) {
    const after = add([ctx.declaredTotal.amount, insured_value.amount], 8);
    if (compare(after, terms.annual_limit.amount) > 0) out.push({ field: "invoice_value.amount", code: "over_annual_limit" });
  }
  return out;
}

function isPositiveSafe(v: string): boolean {
  try {
    return isPositive(v);
  } catch {
    return false;
  }
}

export const DECLARATION_ISSUE_TEXT: Record<DeclarationIssueCode, string> = {
  policy_not_open: "Declarations are made under an open marine cover.",
  policy_archived: "This policy is archived.",
  outside_validity: "The departure date is outside the policy period.",
  mode_not_covered: "The policy doesn't cover this mode of transport.",
  currency_mismatch: "Declare in the policy currency.",
  invoice_value_required: "Enter the invoice value.",
  freight_required: "Enter the freight: the Incoterm doesn't include it.",
  over_shipment_limit: "The insured value is above the policy's per-shipment limit.",
  over_annual_limit: "The insured value would take the policy over its annual limit.",
  shipment_already_declared: "This shipment is already declared under this policy.",
  goods_required: "Describe the goods.",
  uplift_out_of_range: "Uplift is between 0 and 100 percent.",
};

/** Late when declared after departure + the policy's window. */
export function isLateDeclaration(departureDate: string, declareWithinDays: number, declaredOn: string): boolean {
  return dateOnly(declaredOn) > addDays(departureDate, declareWithinDays);
}

export const DECLARATION_TRANSITIONS: Record<DeclarationStatus, readonly DeclarationStatus[]> = {
  draft: ["declared", "cancelled"],
  declared: ["certified", "cancelled"],
  certified: ["cancelled"],
  cancelled: [],
};

export type DeclarationRefusal = "not_allowed" | "certificate_required" | "reason_required" | "already_departed";

/** Why a declaration can't move to `t.to` now, or null. A certified declaration is cancelled only before departure. */
export function declarationTransitionRefusal(d: Pick<InsuranceDeclaration, "status" | "departure_date">, t: DeclarationTransition, today: string = new Date().toISOString().slice(0, 10)): DeclarationRefusal | null {
  if (!DECLARATION_TRANSITIONS[d.status].includes(t.to)) return "not_allowed";
  if (t.to === "certified" && !t.certificate_no?.trim()) return "certificate_required";
  if (t.to === "cancelled") {
    if ((t.reason ?? "").trim().length < 10) return "reason_required";
    if (d.status === "certified" && d.departure_date <= today) return "already_departed";
  }
  return null;
}

export const DECLARATION_REFUSAL_TEXT: Record<DeclarationRefusal, string> = {
  not_allowed: "The declaration can't move to that state from here.",
  certificate_required: "Enter the certificate number the insurer issued.",
  reason_required: "Say why in at least 10 characters.",
  already_departed: "The goods have left: a certified declaration can't be cancelled after departure.",
};

/** Remaining capacity of an open cover's annual limit (null when it has none). */
export function remainingCapacity(policy: Pick<InsurancePolicy, "marine" | "declared_total">): Money | null {
  const limit = policy.marine?.annual_limit;
  if (!limit) return null;
  return money(sub(limit.amount, policy.declared_total.amount, 8), limit.currency);
}

/** Used share of the annual limit in percent (for the usage bar), or null. */
export function usagePct(policy: Pick<InsurancePolicy, "marine" | "declared_total">): number | null {
  const limit = policy.marine?.annual_limit;
  if (!limit || !isPositive(limit.amount)) return null;
  return Number(div(mul(policy.declared_total.amount, "100", 8), limit.amount, 2));
}

/* ---------------- policy validation ---------------- */

export type PolicyIssueCode =
  | "policy_no_required"
  | "insurer_required"
  | "dates_reversed"
  | "terms_required"
  | "rate_out_of_range"
  | "limit_required"
  | "annual_below_shipment"
  | "insured_pct_out_of_range"
  | "currency_mismatch"
  | "uplift_out_of_range";

export function validatePolicy(input: Partial<PolicyCreate>): { field: string; code: PolicyIssueCode }[] {
  const out: { field: string; code: PolicyIssueCode }[] = [];
  if (!input.policy_no?.trim()) out.push({ field: "policy_no", code: "policy_no_required" });
  if (!input.insurer_name?.trim()) out.push({ field: "insurer_name", code: "insurer_required" });
  if (input.valid_from && input.valid_to && input.valid_to <= input.valid_from) out.push({ field: "valid_to", code: "dates_reversed" });
  const cur = input.currency;
  if (input.kind === "credit") {
    const c = input.credit;
    if (!c) return [...out, { field: "credit", code: "terms_required" }];
    if (compare(c.insured_pct, "0") <= 0 || compare(c.insured_pct, "100") > 0) out.push({ field: "credit.insured_pct", code: "insured_pct_out_of_range" });
    if (c.discretionary_limit && cur && c.discretionary_limit.currency !== cur) out.push({ field: "credit.discretionary_limit.currency", code: "currency_mismatch" });
    c.buyer_limits?.forEach((b, i) => {
      if (cur && b.limit.currency !== cur) out.push({ field: `credit.buyer_limits.${i}.limit.currency`, code: "currency_mismatch" });
    });
  } else if (input.kind) {
    const m = input.marine;
    if (!m) return [...out, { field: "marine", code: "terms_required" }];
    if (compare(m.rate_pct, "0") <= 0 || compare(m.rate_pct, "10") > 0) out.push({ field: "marine.rate_pct", code: "rate_out_of_range" });
    if (compare(m.uplift_pct, "0") < 0 || compare(m.uplift_pct, "100") > 0) out.push({ field: "marine.uplift_pct", code: "uplift_out_of_range" });
    if (!isPositiveSafe(m.per_shipment_limit.amount)) out.push({ field: "marine.per_shipment_limit.amount", code: "limit_required" });
    if (cur && m.per_shipment_limit.currency !== cur) out.push({ field: "marine.per_shipment_limit.currency", code: "currency_mismatch" });
    if (m.annual_limit && compare(m.annual_limit.amount, m.per_shipment_limit.amount) < 0) out.push({ field: "marine.annual_limit.amount", code: "annual_below_shipment" });
  }
  return out;
}

export const POLICY_ISSUE_TEXT: Record<PolicyIssueCode, string> = {
  policy_no_required: "Enter the policy number.",
  insurer_required: "Enter the insurer.",
  dates_reversed: "The policy ends after it starts.",
  terms_required: "Fill in the cover terms.",
  rate_out_of_range: "The premium rate is a percent between 0 and 10.",
  limit_required: "Enter the per-shipment limit.",
  annual_below_shipment: "The annual limit can't be below the per-shipment limit.",
  insured_pct_out_of_range: "The insured percentage is between 1 and 100.",
  currency_mismatch: "Use the policy currency.",
  uplift_out_of_range: "Uplift is between 0 and 100 percent.",
};

/* ---------------- payouts ---------------- */

export function deductibleAmount(d: Deductible, insured: Money): Money {
  if (d.kind === "amount") return money(d.amount ?? "0", insured.currency);
  return money(pctOf(insured.amount, d.percent ?? "0", 8), insured.currency);
}

/** Marine: what the insurer pays for an assessed loss — the loss capped at the insured value, minus the deductible, never below 0. */
export function marinePayout(loss: Money, insured: Money, d: Deductible): Money {
  if (loss.currency !== insured.currency) throw new Error("Loss and insured value must share a currency");
  const capped = compare(loss.amount, insured.amount) > 0 ? insured.amount : loss.amount;
  const after = sub(capped, deductibleAmount(d, insured).amount, 8);
  return money(toUnits(after) < BigInt(0) ? "0" : after, loss.currency);
}

/** Credit: the insured share of the loss, capped at the buyer's approved limit (or the discretionary limit). */
export function creditIndemnity(loss: Money, terms: Pick<CreditTerms, "insured_pct" | "discretionary_limit" | "buyer_limits">, partyId: string): { indemnity: Money; cap: Money | null; capped: boolean } {
  const cap = buyerCover(terms, partyId);
  const base = cap && compare(loss.amount, cap.amount) > 0 ? cap.amount : cap ? loss.amount : "0";
  return { indemnity: money(pctOf(base, terms.insured_pct, 8), loss.currency), cap, capped: !!cap && compare(loss.amount, cap.amount) > 0 };
}

/** The cover available on a buyer: an approved limit, else the discretionary limit, else none. */
export function buyerCover(terms: Pick<CreditTerms, "discretionary_limit" | "buyer_limits">, partyId: string): Money | null {
  const lim = terms.buyer_limits.find((b) => b.party_id === partyId && b.status === "approved");
  if (lim) return lim.limit;
  return terms.discretionary_limit ?? null;
}

export type ExposureState = "within" | "over" | "no_cover";

/** Credit exposure on a buyer against its cover. */
export function exposureState(exposure: Money, terms: Pick<CreditTerms, "discretionary_limit" | "buyer_limits">, partyId: string): { state: ExposureState; headroom: Money | null } {
  const cover = buyerCover(terms, partyId);
  if (!cover) return { state: "no_cover", headroom: null };
  const headroom = money(sub(cover.amount, exposure.amount, 8), cover.currency);
  return { state: compare(exposure.amount, cover.amount) > 0 ? "over" : "within", headroom };
}

export function limitTone(l: Pick<BuyerLimit, "status">): "ok" | "warn" | "block" | "neutral" {
  return l.status === "approved" ? "ok" : l.status === "pending" ? "warn" : l.status === "refused" ? "block" : "neutral";
}

/** Credit insurance dates for an overdue invoice: notify a threatened loss by, and file the claim from. */
export function creditDates(terms: Pick<CreditTerms, "notification_days" | "waiting_days">, dueDate: string, notifiedOn?: string | null) {
  const notifyBy = addDays(dueDate, terms.notification_days);
  return { notify_by: notifyBy, claim_from: notifiedOn ? addDays(notifiedOn, terms.waiting_days) : null };
}

export { minorUnits };
