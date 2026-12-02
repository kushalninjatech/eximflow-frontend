import { describe, expect, it } from "vitest";
import {
  buyerCover,
  cifValue,
  creditDates,
  creditIndemnity,
  declarationFigures,
  declarationTransitionRefusal,
  exposureState,
  incotermBasis,
  insuredValue,
  isLateDeclaration,
  marinePayout,
  policyStatus,
  premium,
  remainingCapacity,
  usagePct,
  validateDeclaration,
  validatePolicy,
} from "../logic/insurance";
import { policiesSeed, POLICY_IDS } from "../mock/fixtures";

const usd = (amount: string) => ({ amount, currency: "USD" });
const open = () => policiesSeed().find((p) => p.id === POLICY_IDS.open)!;
const credit = () => policiesSeed().find((p) => p.id === POLICY_IDS.credit)!;

describe("insurance calculators", () => {
  it("knows what each Incoterm includes", () => {
    expect(incotermBasis("fob")).toBe("excludes_freight");
    expect(incotermBasis("CPT")).toBe("includes_freight");
    expect(incotermBasis("CIP")).toBe("includes_insurance");
    expect(incotermBasis("DDP")).toBe("includes_insurance");
  });

  it("builds CIF from FOB + freight with the premium inside CIF", () => {
    // (100 000 + 4 000) / (1 − 0.075 % × 110 %) = 104 085.87
    expect(cifValue({ incoterm: "FOB", invoice: usd("100000"), freight: usd("4000"), ratePct: "0.0750", upliftPct: "10" })).toEqual(usd("104085.87"));
    expect(cifValue({ incoterm: "CFR", invoice: usd("104000"), ratePct: "0.0750", upliftPct: "10" })).toEqual(usd("104085.87"));
    expect(cifValue({ incoterm: "CIF", invoice: usd("104000"), ratePct: "0.0750", upliftPct: "10" })).toEqual(usd("104000.00"));
    expect(() => cifValue({ incoterm: "FOB", invoice: usd("1"), ratePct: "0.1", upliftPct: "10" })).toThrow();
  });

  it("insured value = CIF × (1 + uplift); premium never below the minimum", () => {
    expect(insuredValue(usd("104000"), "10")).toEqual(usd("114400.00"));
    expect(premium(usd("114400"), "0.0750")).toEqual(usd("85.80"));
    expect(premium(usd("10000"), "0.0750", usd("25"))).toEqual(usd("25.00"));
    const f = declarationFigures(open(), { incoterm: "CIF", invoice_value: usd("92750"), freight: null, uplift_pct: null });
    expect(f).toMatchObject({ cif_value: usd("92750.00"), insured_value: usd("102025.00"), premium: usd("76.52"), uplift_pct: "10.00" });
  });

  it("policy status from validity", () => {
    expect(policyStatus({ valid_from: "2026-01-01", valid_to: "2026-12-31" }, "2026-06-01")).toBe("active");
    expect(policyStatus({ valid_from: "2026-01-01", valid_to: "2026-12-31" }, "2026-12-15")).toBe("expiring");
    expect(policyStatus({ valid_from: "2026-01-01", valid_to: "2026-12-31" }, "2027-01-01")).toBe("expired");
    expect(policyStatus({ valid_from: "2027-01-01", valid_to: "2027-12-31" }, "2026-12-02")).toBe("upcoming");
  });

  it("declaration guards: open cover, period, mode, currency, freight, limits, duplicates", () => {
    const p = open();
    const ok = { goods_description: "Dyes", departure_date: p.valid_from, mode: "sea" as const, incoterm: "CIF", invoice_value: usd("50000") };
    expect(validateDeclaration(p, ok)).toEqual([]);
    expect(validateDeclaration({ ...p, kind: "marine_single" }, ok).map((i) => i.code)).toEqual(["policy_not_open"]);
    expect(validateDeclaration(p, { ...ok, departure_date: "2001-01-01" }).map((i) => i.code)).toContain("outside_validity");
    expect(validateDeclaration({ ...p, marine: { ...p.marine!, modes: ["sea"] } }, { ...ok, mode: "air" }).map((i) => i.code)).toContain("mode_not_covered");
    expect(validateDeclaration(p, { ...ok, invoice_value: { amount: "100", currency: "EUR" } }).map((i) => i.code)).toContain("currency_mismatch");
    expect(validateDeclaration(p, { ...ok, incoterm: "FOB" }).map((i) => i.code)).toContain("freight_required");
    expect(validateDeclaration(p, { ...ok, invoice_value: usd("700000") }).map((i) => i.code)).toContain("over_shipment_limit");
    expect(validateDeclaration(p, ok, { declaredTotal: usd("11950000") }).map((i) => i.code)).toContain("over_annual_limit");
    expect(validateDeclaration(p, ok, { alreadyDeclared: true }).map((i) => i.code)).toContain("shipment_already_declared");
    expect(validateDeclaration(p, { ...ok, invoice_value: usd("0") }).map((i) => i.code)).toContain("invoice_value_required");
  });

  it("declaration transitions and lateness", () => {
    expect(declarationTransitionRefusal({ status: "draft", departure_date: "2026-12-10" }, { to: "declared" })).toBeNull();
    expect(declarationTransitionRefusal({ status: "draft", departure_date: "2026-12-10" }, { to: "certified", certificate_no: "X" })).toBe("not_allowed");
    expect(declarationTransitionRefusal({ status: "declared", departure_date: "2026-12-10" }, { to: "certified", certificate_no: " " })).toBe("certificate_required");
    expect(declarationTransitionRefusal({ status: "declared", departure_date: "2026-12-10" }, { to: "cancelled", reason: "short" })).toBe("reason_required");
    expect(declarationTransitionRefusal({ status: "certified", departure_date: "2026-11-01" }, { to: "cancelled", reason: "Buyer cancelled the order" }, "2026-12-02")).toBe("already_departed");
    expect(declarationTransitionRefusal({ status: "cancelled", departure_date: "2026-12-10" }, { to: "declared" })).toBe("not_allowed");
    expect(isLateDeclaration("2026-11-28", 2, "2026-12-02")).toBe(true);
    expect(isLateDeclaration("2026-11-28", 2, "2026-11-30")).toBe(false);
  });

  it("capacity and usage of an open cover", () => {
    const p = { ...open(), declared_total: usd("3000000.00") };
    expect(remainingCapacity(p)).toEqual(usd("9000000.00"));
    expect(usagePct(p)).toBe(25);
    expect(remainingCapacity({ ...p, marine: { ...p.marine!, annual_limit: null } })).toBeNull();
  });

  it("policy validation", () => {
    const p = open();
    expect(validatePolicy({ ...p, credit: null })).toEqual([]);
    expect(validatePolicy({ ...p, credit: null, policy_no: "", valid_to: p.valid_from }).map((i) => i.code)).toEqual(["policy_no_required", "dates_reversed"]);
    expect(validatePolicy({ ...p, credit: null, marine: { ...p.marine!, rate_pct: "12" } }).map((i) => i.code)).toEqual(["rate_out_of_range"]);
    expect(validatePolicy({ ...p, credit: null, marine: { ...p.marine!, annual_limit: usd("1000") } }).map((i) => i.code)).toEqual(["annual_below_shipment"]);
    const c = credit();
    expect(validatePolicy({ ...c, marine: null })).toEqual([]);
    expect(validatePolicy({ ...c, marine: null, credit: { ...c.credit!, insured_pct: "120" } }).map((i) => i.code)).toEqual(["insured_pct_out_of_range"]);
  });

  it("marine payout: capped at insured value, minus the deductible, never negative", () => {
    const d = { kind: "amount" as const, amount: "500", percent: null };
    expect(marinePayout(usd("2300"), usd("20000"), d)).toEqual(usd("1800.00"));
    expect(marinePayout(usd("50000"), usd("20000"), d)).toEqual(usd("19500.00"));
    expect(marinePayout(usd("300"), usd("20000"), d)).toEqual(usd("0.00"));
    expect(marinePayout(usd("10000"), usd("20000"), { kind: "percent", amount: null, percent: "0.5" })).toEqual(usd("9900.00"));
  });

  it("credit indemnity: insured share, capped at the buyer's approved limit or the discretionary limit", () => {
    const terms = credit().credit!;
    const savanna = terms.buyer_limits.find((b) => b.country === "KE")!;
    expect(creditIndemnity(usd("38500"), terms, savanna.party_id)).toMatchObject({ indemnity: usd("34650.00"), capped: false });
    expect(creditIndemnity(usd("80000"), terms, savanna.party_id)).toMatchObject({ indemnity: usd("54000.00"), capped: true });
    const refused = terms.buyer_limits.find((b) => b.status === "refused")!;
    expect(buyerCover(terms, refused.party_id)).toEqual(usd("50000.00"));
    expect(creditIndemnity(usd("1000"), { ...terms, discretionary_limit: null }, "nobody")).toMatchObject({ indemnity: usd("0.00"), cap: null });
    expect(exposureState(usd("70000"), terms, savanna.party_id).state).toBe("over");
    expect(exposureState(usd("10000"), { ...terms, discretionary_limit: null }, "nobody").state).toBe("no_cover");
    expect(creditDates(terms, "2026-09-01", "2026-10-15")).toEqual({ notify_by: "2026-10-31", claim_from: "2027-03-14" });
  });
});
