import { describe, expect, it } from "vitest";
import { applyOverrides, nextVersion, parseCondition, previewRules } from "../conditions";
import { SAMPLE_SHIPMENTS } from "../fixtures";
import type { Rule } from "../types";

const sample = (ref: string) => SAMPLE_SHIPMENTS.find((s) => s.ref === ref)!;
const rule = (condition: string, if_missing: Rule["if_missing"] = "blocks"): Rule => ({ id: condition, condition, document: condition, issuer: "You", lead_days: 0, anchor: "BL draft", if_missing });

describe("rule language", () => {
  it("parses always, =, in, lists and flags", () => {
    expect(parseCondition("always")).toEqual({ ok: true, clauses: [] });
    const p = parseCondition("port = DEHAM and UN class in (3, 8) and steel product");
    expect(p.ok && p.clauses).toEqual([
      { kind: "eq", field: "port", values: ["DEHAM"], text: "port = DEHAM" },
      { kind: "in", field: "UN class", values: ["3", "8"], text: "UN class in (3, 8)" },
      { kind: "flag", flag: "steel product", text: "steel product" },
    ]);
  });

  it("explains what is wrong", () => {
    expect(parseCondition("")).toMatchObject({ ok: false });
    expect(parseCondition("colour = red")).toMatchObject({ ok: false, error: expect.stringMatching(/isn’t a field/) });
    expect(parseCondition("payment = ")).toMatchObject({ ok: false, error: expect.stringMatching(/Give a value/) });
    expect(parseCondition("payment = LC, DA")).toMatchObject({ ok: false, error: expect.stringMatching(/in \(…\)/) });
  });

  it("previews required documents deterministically", () => {
    const rules = [rule("always"), rule("UN class = 3"), rule("container = ISO tank"), rule("destination in EU", "warns"), rule("payment = LC", "warns")];
    const r = previewRules(rules, sample("EXP-0418"));
    expect(r.required.map((x) => x.rule.condition)).toEqual(["always", "UN class = 3", "destination in EU"]);
    expect(r.skipped).toEqual([
      { rule: rules[2], reason: "Not met: container = ISO tank" },
      { rule: rules[4], reason: "Not met: payment = LC" },
    ]);
    expect([r.blocks, r.warns]).toEqual([2, 1]);
  });

  it("applies overrides, and matches leading words (LC 60 is LC)", () => {
    const s = applyOverrides(sample("EXP-0418"), { payment: "LC 60", container: "ISO tank" });
    const r = previewRules([rule("payment = LC"), rule("container = ISO tank"), rule("buyer = Rhein Chemie")], s);
    expect(r.required).toHaveLength(3);
  });

  it("never applies a condition it can't read", () => {
    const r = previewRules([rule("colour = red")], sample("EXP-0418"));
    expect(r.required).toHaveLength(0);
    expect(r.skipped[0].reason).toMatch(/can’t be read/);
  });

  it("bumps the minor version", () => {
    expect(nextVersion("v3.2")).toBe("v3.3");
    expect(nextVersion("v1.9")).toBe("v1.10");
  });
});
