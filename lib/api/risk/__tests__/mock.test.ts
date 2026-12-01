import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError, etagFor, setApiMode } from "@/lib/api/core";
import { subscribeMockStream, type StreamEvent } from "@/lib/api/stream";
import { riskApi, resetRiskMock, setRiskMockActor } from "../index";
import { POLICY_IDS } from "../mock/fixtures";
import { PARTIES, SHIPMENTS } from "../mock/world";

async function fails(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error("expected the call to fail");
}

beforeEach(() => {
  resetRiskMock();
  setRiskMockActor(null);
  setApiMode("mock");
});
afterEach(() => {
  setApiMode(null);
  setRiskMockActor(null);
});

describe("screening mock", () => {
  it("lists the seven official lists with current versions", async () => {
    const lists = await riskApi.listScreeningLists();
    expect(lists.map((l) => l.code)).toEqual(["us_csl", "uk_sl", "un_sc", "eu_fsf", "ca_sema", "au_dfat", "ch_seco"]);
    expect(lists.every((l) => l.current_version?.label)).toBe(true);
  });

  it("filters the log: needs a decision, by party, by trigger, by text; newest first; pages", async () => {
    const pending = await riskApi.listScreenings({ has_pending: true });
    expect(pending.items.length).toBeGreaterThanOrEqual(3);
    expect(pending.items.every((s) => s.pending_count > 0)).toBe(true);
    const party = await riskApi.listScreenings({ party_id: PARTIES.rhein.id });
    expect(party.items.every((s) => s.party_id === PARTIES.rhein.id)).toBe(true);
    const sorted = party.items.map((s) => s.screened_at);
    expect([...sorted].sort().reverse()).toEqual(sorted);
    expect((await riskApi.listScreenings({ trigger: "order_confirmation" })).items[0].context?.ref).toBe("SO-2026-0336");
    expect((await riskApi.listScreenings({ q: "petro logistics" })).items[0].party_id).toBe(PARTIES.baltic.id);
    const page1 = await riskApi.listScreenings({}, { limit: 5 });
    expect(page1.items).toHaveLength(5);
    expect(page1.next_cursor).toBe("5");
  });

  it("screen now: runs the matcher against current lists and holds the party on a hit", async () => {
    const events: StreamEvent[] = [];
    const off = subscribeMockStream((e) => events.push(e));
    const res = await riskApi.runScreening(PARTIES.baltic.id, {}, { idempotencyKey: "k1" });
    off();
    expect(res.trigger).toBe("manual");
    expect(res.status).toBe("potential_match");
    expect(res.matches.some((m) => m.match_type === "exact" && m.entry.name_kind === "former")).toBe(true);
    expect(res.lists).toHaveLength(7);
    expect(events.map((e) => e.type)).toContain("screening.completed");
    const again = await riskApi.runScreening(PARTIES.baltic.id, {}, { idempotencyKey: "k1" });
    expect(again.id).toBe(res.id);
    const clean = await riskApi.runScreening(PARTIES.lakeshore.id, {});
    expect(clean.status).toBe("clear");
  });

  it("a match cleared on the same list version stays cleared on a re-screen", async () => {
    const res = await riskApi.runScreening(PARTIES.savanna.id, {});
    expect(res.matches.length).toBeGreaterThan(0);
    expect(res.matches.every((m) => m.status === "cleared")).toBe(true);
    expect(res.pending_count).toBe(0);
  });

  it("deciding: owner or finance only, needs If-Match, 412 on stale, 422 short reason, 409 once decided", async () => {
    const [held] = (await riskApi.listScreenings({ has_pending: true, party_id: PARTIES.baltic.id })).items;
    const detail = await riskApi.getScreening(held.id);
    const m = detail.matches.find((x) => x.status === "pending")!;
    const body = { decision: "cleared" as const, reason: "Different registry number and directors (checked 2 Dec)." };

    setRiskMockActor("demo_ops");
    expect((await fails(riskApi.decideMatch(m.id, body, { ifMatch: etagFor(m.version) }))).kind).toBe("forbidden");
    setRiskMockActor("demo_finance");
    expect((await fails(riskApi.decideMatch(m.id, body, {}))).status).toBe(428);
    expect((await fails(riskApi.decideMatch(m.id, body, { ifMatch: etagFor(m.version + 3) }))).kind).toBe("precondition_failed");
    const short = await fails(riskApi.decideMatch(m.id, { ...body, reason: "ok" }, { ifMatch: etagFor(m.version) }));
    expect(short.kind).toBe("validation");
    expect(short.fieldErrors.reason).toBeDefined();

    const decided = await riskApi.decideMatch(m.id, body, { ifMatch: etagFor(m.version) });
    expect(decided).toMatchObject({ status: "cleared", decided_by_name: "Meera Iyer", version: m.version + 1 });
    const after = await riskApi.getScreening(held.id);
    expect(after.pending_count).toBe(0);
    expect((await fails(riskApi.decideMatch(m.id, body, { ifMatch: etagFor(decided.version) }))).code).toBe("already_decided");
  });

  it("viewers can read but not screen", async () => {
    setRiskMockActor("demo_viewer");
    await expect(riskApi.listScreenings({})).resolves.toBeDefined();
    expect((await fails(riskApi.runScreening(PARTIES.rhein.id, {}))).kind).toBe("forbidden");
  });
});

describe("insurance mock", () => {
  it("lists policies with live usage; expired last; filters by kind", async () => {
    const all = await riskApi.listPolicies({});
    expect(all.items.at(-1)?.status).toBe("expired");
    const open = all.items.find((p) => p.id === POLICY_IDS.open)!;
    expect(open.declarations_count).toBeGreaterThan(0);
    expect(Number(open.declared_total.amount)).toBeGreaterThan(0);
    expect((await riskApi.listPolicies({ kind: "credit" })).items.map((p) => p.policy_no)).toEqual(["NCA-CR-2026-3381"]);
  });

  it("creates with validation and refuses a duplicate policy number", async () => {
    const p = await riskApi.getPolicy(POLICY_IDS.open);
    const body = { kind: "marine_open" as const, policy_no: "HMI/MOC/27/00001", insurer_name: p.insurer_name, currency: "USD", valid_from: "2027-01-01", valid_to: "2027-12-31", marine: p.marine };
    setRiskMockActor("demo_ops");
    expect((await fails(riskApi.createPolicy(body))).kind).toBe("forbidden");
    setRiskMockActor(null);
    const created = await riskApi.createPolicy(body, { idempotencyKey: "pol-1" });
    expect(created).toMatchObject({ status: "upcoming", version: 1 });
    expect((await fails(riskApi.createPolicy({ ...body }))).code).toBe("duplicate_policy_no");
    const bad = await fails(riskApi.createPolicy({ ...body, policy_no: "X-2", valid_to: "2026-01-01" }));
    expect(bad.fieldErrors.valid_to).toBeDefined();
  });

  it("archiving a policy with open declarations is 409 has_dependents", async () => {
    const p = await riskApi.getPolicy(POLICY_IDS.open);
    const err = await fails(riskApi.archivePolicy(p.id, { ifMatch: etagFor(p.version) }));
    expect(err.kind).toBe("has_dependents");
    expect(err.dependents[0].refs.length).toBeGreaterThan(0);
    const lapsed = await riskApi.getPolicy(POLICY_IDS.lapsed);
    await riskApi.archivePolicy(lapsed.id, { ifMatch: etagFor(lapsed.version) });
    expect((await riskApi.listPolicies({})).items.some((x) => x.id === lapsed.id)).toBe(false);
  });

  it("updating keeps versions and refuses a currency change once declared", async () => {
    const p = await riskApi.getPolicy(POLICY_IDS.open);
    expect((await fails(riskApi.updatePolicy(p.id, { notes: "x" }, { ifMatch: etagFor(p.version - 1) }))).kind).toBe("precondition_failed");
    const saved = await riskApi.updatePolicy(p.id, { notes: "Renewal due." }, { ifMatch: etagFor(p.version) });
    expect(saved.version).toBe(p.version + 1);
    expect((await fails(riskApi.updatePolicy(p.id, { currency: "EUR" }, { ifMatch: etagFor(saved.version) }))).code).toBe("currency_locked");
  });

  it("declares a shipment: computes figures, guards duplicates and limits, walks the states", async () => {
    const s = SHIPMENTS[3];
    const existing = (await riskApi.listDeclarations({ shipment_id: s.id })).items[0];
    expect(existing.status).toBe("draft");
    const dup = await fails(riskApi.createDeclaration({ policy_id: POLICY_IDS.open, shipment_id: s.id, shipment_ref: s.ref, buyer_name: "x", origin: "a", destination: "b", mode: "sea", departure_date: s.etd, goods_description: "g", incoterm: "CIP", invoice_value: { amount: "10", currency: "USD" } }));
    expect(dup.fieldErrors.shipment_id).toBeDefined();

    const edited = await riskApi.updateDeclaration(existing.id, { invoice_value: { amount: "50000.00", currency: "USD" } }, { ifMatch: etagFor(existing.version) });
    expect(edited.insured_value).toEqual({ amount: "55000.00", currency: "USD" });
    expect(edited.premium).toEqual({ amount: "41.25", currency: "USD" });

    const declared = await riskApi.transitionDeclaration(existing.id, { to: "declared" }, { ifMatch: etagFor(edited.version) });
    expect(declared.status).toBe("declared");
    expect((await fails(riskApi.updateDeclaration(existing.id, { goods_description: "x" }, { ifMatch: etagFor(declared.version) }))).code).toBe("not_editable");
    expect((await fails(riskApi.archiveDeclaration(existing.id, { ifMatch: etagFor(declared.version) }))).code).toBe("cancel_instead");
    const noCert = await fails(riskApi.transitionDeclaration(existing.id, { to: "certified", certificate_no: "" }, { ifMatch: etagFor(declared.version) }));
    expect(noCert.kind).toBe("validation");
    const cert = await riskApi.transitionDeclaration(existing.id, { to: "certified", certificate_no: "HMI-C-26-120001" }, { ifMatch: etagFor(declared.version) });
    expect(cert.certificate_no).toBe("HMI-C-26-120001");
    expect((await fails(riskApi.transitionDeclaration(existing.id, { to: "declared" }, { ifMatch: etagFor(cert.version) }))).code).toBe("not_allowed");
    const usage = await riskApi.getPolicy(POLICY_IDS.open);
    expect(usage.declarations_count).toBeGreaterThan(0);
  });

  it("refuses a declaration above the per-shipment limit", async () => {
    const s = SHIPMENTS[3];
    const err = await fails(riskApi.createDeclaration({ policy_id: POLICY_IDS.open, shipment_id: "0190f0d4-2000-7000-9000-000000000099", shipment_ref: "EXP-2026-0499", buyer_name: "x", origin: "a", destination: "b", mode: "sea", departure_date: s.etd, goods_description: "g", incoterm: "CIF", invoice_value: { amount: "800000", currency: "USD" } }));
    expect(err.problem.details?.codes).toContain("over_shipment_limit");
  });
});
