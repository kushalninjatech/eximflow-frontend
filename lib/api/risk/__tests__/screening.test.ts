import { describe, expect, it } from "vitest";
import { heldPartyIds, isOutdated, matchTone, partyScreeningState, rollup, scorePercent, screeningSummary, sortMatches, validateDecision } from "../logic/screening";

const lists = [{ code: "us_csl" as const, current_version: { id: "v", label: "2026-12-01", published_at: null, fetched_at: "", entry_count: 1 } }];

describe("screening rules", () => {
  it("a decision needs a choice and a reason of 10+ characters, once", () => {
    expect(validateDecision({ status: "pending" }, { decision: "cleared", reason: "Different country and registration no." })).toEqual([]);
    expect(validateDecision({ status: "pending" }, { decision: "cleared", reason: "nope" }).map((i) => i.code)).toEqual(["reason_too_short"]);
    expect(validateDecision({ status: "pending" }, { reason: "long enough reason" }).map((i) => i.code)).toEqual(["decision_required"]);
    expect(validateDecision({ status: "cleared" }, { decision: "confirmed", reason: "long enough reason" }).map((i) => i.code)).toContain("already_decided");
  });

  it("tones carry meaning: undecided strong blocks, possible warns, cleared is fine", () => {
    expect(matchTone({ status: "pending", match_type: "exact" })).toBe("block");
    expect(matchTone({ status: "pending", match_type: "possible" })).toBe("warn");
    expect(matchTone({ status: "cleared", match_type: "exact" })).toBe("ok");
    expect(matchTone({ status: "confirmed", match_type: "possible" })).toBe("block");
  });

  it("rolls a screening up from its matches and sorts pending, closest first", () => {
    expect(rollup([])).toEqual({ status: "clear", match_count: 0, pending_count: 0 });
    expect(rollup([{ status: "pending" }, { status: "cleared" }])).toEqual({ status: "potential_match", match_count: 2, pending_count: 1 });
    const sorted = sortMatches([
      { status: "cleared", match_type: "exact", score: "1.00" },
      { status: "pending", match_type: "possible", score: "0.86" },
      { status: "pending", match_type: "strong", score: "0.95" },
    ] as const);
    expect(sorted.map((m) => m.score)).toEqual(["0.95", "0.86", "1.00"]);
    expect(scorePercent("0.94")).toBe(94);
  });

  it("a party is held while any match is undecided, outdated after a list update", () => {
    const s = (over: object) => ({ screened_at: "2026-11-01T00:00:00Z", pending_count: 0, status: "clear" as const, lists: [{ code: "us_csl" as const, version_label: "2026-12-01" }], ...over });
    expect(partyScreeningState([])).toBe("never");
    expect(partyScreeningState([s({ pending_count: 1, status: "potential_match" })])).toBe("held");
    expect(partyScreeningState([s({})], 1)).toBe("confirmed");
    expect(partyScreeningState([s({ lists: [{ code: "us_csl", version_label: "2026-11-24" }] })], 0, lists)).toBe("outdated");
    expect(partyScreeningState([s({})], 0, lists)).toBe("clear");
    expect(isOutdated({ lists: [{ code: "us_csl", version_label: "2026-12-01" }] }, lists)).toBe(false);
  });

  it("summarises the log", () => {
    const rows = [
      { status: "clear" as const, pending_count: 0, party_id: "a" },
      { status: "potential_match" as const, pending_count: 2, party_id: "b" },
      { status: "potential_match" as const, pending_count: 1, party_id: "b" },
    ];
    expect(screeningSummary(rows)).toEqual({ total: 3, clear: 1, potential: 2, pending_matches: 3, held_parties: 1 });
    expect([...heldPartyIds(rows)]).toEqual(["b"]);
  });
});
