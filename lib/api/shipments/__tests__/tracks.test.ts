import { describe, expect, it } from "vitest";
import {
  Requirement,
  TransitionError,
  checkpoint,
  decide,
  derive,
  emptyFacts,
  guardMessage,
  legacyStage,
  obligations,
  options,
  parseRequirement,
  phaseOf,
  requirementLabel,
  supported,
  type TrackFacts,
  type TrackSnapshot,
} from "../logic/tracks";

const snap = (p: Partial<TrackSnapshot> = {}): TrackSnapshot => ({
  status: "open",
  ops: "planning",
  documents: "not_started",
  money: "not_invoiced",
  regulatory: "not_started",
  trade_direction: "export",
  realisation_required: true,
  ...p,
});

const facts = (s: Partial<TrackSnapshot> = {}, f: Partial<Omit<TrackFacts, "snapshot">> = {}): TrackFacts => ({ ...emptyFacts(snap(s)), ...f });

function refused(fn: () => unknown): TransitionError {
  try {
    fn();
  } catch (e) {
    if (e instanceof TransitionError) return e;
    throw e;
  }
  throw new Error("expected a refusal");
}

describe("phase and checkpoint", () => {
  it("leads with the shipment's status, then how far the cargo is", () => {
    expect(phaseOf(snap({ status: "cancelled" }))).toBe("cancelled");
    expect(phaseOf(snap({ status: "on_hold", ops: "sailed" }))).toBe("on_hold");
    expect(phaseOf(snap())).toBe("planning");
    expect(phaseOf(snap({ ops: "gated_in" }))).toBe("pre_shipment");
    expect(phaseOf(snap({ ops: "sailed" }))).toBe("in_transit");
    expect(phaseOf(snap({ ops: "arrived" }))).toBe("post_shipment");
    expect(phaseOf(snap({ ops: "delivered", documents: "released", money: "realised", regulatory: "complete" }))).toBe("ready_to_close");
  });

  it("is ready to close with money paid when the pack doesn't realise proceeds", () => {
    expect(phaseOf(snap({ ops: "delivered", documents: "released", money: "paid", regulatory: "not_applicable", realisation_required: false }))).toBe("ready_to_close");
    expect(phaseOf(snap({ ops: "delivered", documents: "released", money: "paid", regulatory: "complete", realisation_required: true }))).toBe("post_shipment");
  });

  it("maps to the required-documents checkpoint and the deprecated stage", () => {
    expect(checkpoint(snap({ ops: "booked" }))).toBe("booking");
    expect(checkpoint(snap({ ops: "booked", documents: "in_progress" }))).toBe("docs");
    expect(checkpoint(snap({ ops: "gated_in", regulatory: "filed" }))).toBe("customs");
    expect(checkpoint(snap({ ops: "sailed" }))).toBe("at_sea");
    expect(checkpoint(snap({ ops: "arrived" }))).toBe("arrived");
    expect(checkpoint(snap({ ops: "delivered", documents: "released" }))).toBe("payment");
    expect(legacyStage(snap({ status: "on_hold" }))).toBe("on_hold");
    expect(legacyStage(snap({ ops: "sailed" }))).toBe("at_sea");
  });
});

describe("derived moves", () => {
  it("moves every track to the furthest state its facts prove, skipping states", () => {
    const f = facts({}, {
      line_count: 2,
      has_confirmed_booking: true,
      milestones_done: new Set(["CARGO_READY", "GATE_IN", "CUSTOMS_CLEARED", "SAILED"]),
      required_documents: 3,
      documents_started: 3,
      invoices: 1,
      customs_filed: true,
    });
    const moves = derive(f);
    const to = Object.fromEntries(moves.map((m) => [m.track, m.to_state]));
    // Sailed needs regulatory cleared: the fixpoint gets there in the same pass.
    expect(to).toEqual({ ops: "sailed", documents: "approved", money: "invoiced", regulatory: "post_shipment" });
    expect(moves.find((m) => m.track === "ops")!.evidence).toEqual(["milestone:SAILED"]);
    expect(moves.every((m) => m.source === "derived")).toBe(true);
  });

  it("never moves back, and holds a cross-track guard (export sailing needs clearance)", () => {
    const f = facts({ ops: "gated_in" }, { milestones_done: new Set(["SAILED"]), pre_shipment_outstanding: ["CI"], required_documents: 1 });
    // A SAILED milestone proves gated in (evidence of a later state counts), not sailed.
    expect(supported(f, "ops")).toBe("gated_in");
    expect(derive(f).find((m) => m.track === "ops")).toBeUndefined();
  });

  it("does nothing on a closed or cancelled shipment", () => {
    expect(derive(facts({ status: "closed" }, { invoices: 1 }))).toEqual([]);
  });

  it("realises money only where the pack requires it", () => {
    const paid = { invoices: 1, invoices_paid: 1, invoices_with_payment: 1, realisations: 1, realisations_complete: 1 };
    expect(supported(facts({}, paid), "money")).toBe("realised");
    expect(supported(facts({ realisation_required: false }, paid), "money")).toBe("paid");
  });
});

describe("manual moves", () => {
  it("allows a forward move whose requirements hold", () => {
    const m = decide(facts({}, { line_count: 1, has_confirmed_booking: true }), "ops", "booked");
    expect(m).toMatchObject({ track: "ops", from_state: "planning", to_state: "booked", source: "manual", reason: null });
  });

  it("refuses a forward move with what's missing", () => {
    const e = refused(() => decide(facts(), "ops", "booked"));
    expect(e.code).toBe("guard_failed");
    expect(e.missing).toEqual([Requirement.CARGO_LINES, Requirement.CONFIRMED_BOOKING]);
    expect(e.message).toBe("To move Operations to Booked this shipment needs at least one cargo line, a confirmed booking.");
  });

  it("needs a reason to go back, and refuses while facts prove the later state", () => {
    expect(refused(() => decide(facts({ ops: "booked" }), "ops", "planning")).missing).toEqual([Requirement.REASON]);
    const proven = refused(() => decide(facts({ ops: "booked" }, { line_count: 1, has_confirmed_booking: true }), "ops", "planning", "Booking was cancelled"));
    expect(proven.missing).toEqual(["facts:ops:booked"]);
    expect(decide(facts({ ops: "booked" }), "ops", "planning", "Carrier withdrew the booking").reason).toBe("Carrier withdrew the booking");
  });

  it("needs a reason for not applicable, and treats it as a side state", () => {
    expect(refused(() => decide(facts(), "regulatory", "not_applicable", "  ")).missing).toEqual([Requirement.REASON]);
    expect(decide(facts(), "regulatory", "not_applicable", "Samples, no declaration needed").to_state).toBe("not_applicable");
  });

  it("refuses unknown, same and frozen moves", () => {
    expect(refused(() => decide(facts(), "ops", "teleported")).code).toBe("illegal_transition");
    expect(refused(() => decide(facts(), "ops", "planning")).code).toBe("illegal_transition");
    expect(refused(() => decide(facts({ status: "on_hold" }, { line_count: 1, has_confirmed_booking: true }), "ops", "booked")).code).toBe("shipment_on_hold");
    expect(refused(() => decide(facts({ status: "cancelled" }), "ops", "booked")).code).toBe("illegal_transition");
    expect(refused(() => decide(facts({ realisation_required: false }), "money", "realised")).code).toBe("illegal_transition");
  });

  it("guards the cross-track rules", () => {
    expect(refused(() => decide(facts({ ops: "gated_in" }, { milestones_done: new Set(["SAILED"]) }), "ops", "sailed")).missing).toEqual(["track:regulatory:cleared"]);
    expect(refused(() => decide(facts({ documents: "approved" }), "documents", "released")).missing).toEqual(["track:ops:sailed"]);
    expect(refused(() => decide(facts({}, { pre_shipment_outstanding: ["CI", "PL"] }), "regulatory", "filed")).missing).toEqual(["document:CI", "document:PL"]);
    const imp = facts({ trade_direction: "import", ops: "arrived" }, { milestones_done: new Set(["ARRIVED"]) });
    expect(refused(() => decide(imp, "ops", "delivered")).missing).toEqual(["track:regulatory:cleared"]);
  });

  it("lets a person move an import's money (payables aren't recorded yet)", () => {
    expect(decide(facts({ trade_direction: "import" }), "money", "invoiced").to_state).toBe("invoiced");
    expect(refused(() => decide(facts(), "money", "invoiced")).missing).toEqual([Requirement.INVOICE]);
  });
});

describe("shipment status", () => {
  it("holds and cancels with a reason, resumes from hold", () => {
    expect(refused(() => decide(facts(), "shipment", "on_hold")).missing).toEqual([Requirement.REASON]);
    expect(decide(facts(), "shipment", "on_hold", "Buyer asked to wait").to_state).toBe("on_hold");
    expect(decide(facts({ status: "on_hold" }), "shipment", "open").to_state).toBe("open");
    expect(decide(facts({ status: "on_hold" }), "shipment", "cancelled", "Order cancelled").to_state).toBe("cancelled");
    expect(refused(() => decide(facts({ status: "on_hold" }), "shipment", "closed")).code).toBe("illegal_transition");
  });

  it("closes only when all four tracks are complete, naming what's still owed", () => {
    const e = refused(() => decide(facts({ ops: "delivered", documents: "released", money: "paid", regulatory: "post_shipment" }, { invoices: 1, invoices_paid: 1, realisations: 1, realisations_complete: 0, incentive_claims_open: 1 }), "shipment", "closed"));
    expect(e.missing).toEqual(["track:money:complete", "track:regulatory:complete", Requirement.REALISATION_CERTIFICATE, Requirement.INCENTIVE_CLAIMS]);
    expect(decide(facts({ ops: "delivered", documents: "released", money: "realised", regulatory: "complete" }), "shipment", "closed").to_state).toBe("closed");
  });

  it("lists open obligations", () => {
    expect(obligations(facts({}, { invoices: 2, invoices_paid: 1 }))).toEqual([Requirement.INVOICES_PAID, Requirement.REALISATION]);
  });
});

describe("options for the change-status dialog", () => {
  it("offers every move with what it needs; backward moves need a reason", () => {
    const opts = options(facts({ ops: "booked" }, { line_count: 1, has_confirmed_booking: true }));
    const back = opts.find((o) => o.track === "ops" && o.to === "planning")!;
    expect(back).toMatchObject({ backward: true, needs_reason: true, allowed: false });
    expect(back.missing).toEqual(["facts:ops:booked"]);
    const hold = opts.find((o) => o.track === "shipment" && o.to === "on_hold")!;
    expect(hold).toMatchObject({ needs_reason: true, allowed: true, missing: [] });
    const sailed = opts.find((o) => o.track === "ops" && o.to === "sailed")!;
    expect(sailed.allowed).toBe(false);
    expect(opts.some((o) => o.track === "money" && o.to === "realised")).toBe(true);
  });

  it("offers nothing on a closed shipment and only status moves on hold", () => {
    expect(options(facts({ status: "closed" }))).toEqual([]);
    expect(new Set(options(facts({ status: "on_hold" })).map((o) => o.track))).toEqual(new Set(["shipment"]));
  });
});

describe("labels", () => {
  it("reads requirement codes the way the API writes missing_labels", () => {
    expect(requirementLabel("document:CI", (c) => (c === "CI" ? "Commercial invoice" : c))).toBe("the Commercial invoice approved or waived");
    expect(requirementLabel("milestone:SAILED")).toBe('the milestone "Sailed"');
    expect(requirementLabel("track:regulatory:cleared")).toBe("Regulatory at Cleared or later");
    expect(requirementLabel("track:money:complete")).toBe("Money complete");
    expect(requirementLabel("facts:ops:booked")).toBe("the recorded facts corrected first (they show Operations at Booked)");
    expect(requirementLabel("customs:cleared")).toBe("customs clearance recorded on the declaration");
    expect(guardMessage("documents", "approved", ["document:PL"])).toBe("To move Documents to Approved this shipment needs the PL approved or waived.");
  });

  it("parses requirement codes for links to where they're fixed", () => {
    expect(parseRequirement("document:COO")).toEqual({ kind: "document", code: "COO" });
    expect(parseRequirement("milestone:GATE_IN")).toEqual({ kind: "milestone", code: "GATE_IN" });
    expect(parseRequirement("track:ops:sailed")).toEqual({ kind: "track", track: "ops", state: "sailed" });
    expect(parseRequirement("invoice")).toEqual({ kind: "simple", code: "invoice" });
  });
});
