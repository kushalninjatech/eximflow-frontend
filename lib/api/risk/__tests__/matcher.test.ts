import { describe, expect, it } from "vitest";
import { classify, jaroWinkler, normaliseName, scoreNames, skeleton } from "../logic/matcher";

describe("deterministic name matcher (port of ADR 0234 §4)", () => {
  it("normalises accents, punctuation, dotted abbreviations and legal forms", () => {
    expect(normaliseName("Al-Noor Polymers Trading L.L.C.").tokens).toEqual(["al", "noor", "polymers", "trading"]);
    expect(normaliseName("Anadolu Kimya Dış Ticaret A.Ş.").tokens).toEqual(["anadolu", "kimya", "dis", "ticaret"]);
    expect(normaliseName("Rheinwerk Chemiehandel GmbH").tokens).toEqual(["rheinwerk", "chemiehandel"]);
  });

  it("is exact regardless of word order, legal form or spacing", () => {
    expect(scoreNames("Petro Trade Baltic OU", "Baltic Petro Trade").match_type).toBe("exact");
    expect(scoreNames("Petrotrade Baltic", "Petro Trade Baltic").value).toBe(1);
  });

  it("finds transliteration variants and near spellings", () => {
    expect(skeleton("mohammed")).toBe(skeleton("muhammad"));
    expect(jaroWinkler("martha", "marhta")).toBeCloseTo(0.961, 3);
    const s = scoreNames("Kaspian Petro Shipping Holding", "Kaspian Petroleum Shipping Holding");
    expect(s.match_type).not.toBeNull();
  });

  it("guards against false positives on short and generic words", () => {
    expect(scoreNames("ABC Trading", "ABD Trading").match_type).toBeNull();
    expect(scoreNames("Global Trading International", "Rheinwerk Chemiehandel").match_type).toBeNull();
    expect(scoreNames("Lakeshore Coatings Inc.", "Baltic Petro Logistics").value).toBeLessThan(0.5);
  });

  it("matches weak aliases only when identical", () => {
    expect(scoreNames("KPS Holding Ltd", "KPS Holding", "weak").match_type).toBe("exact");
    expect(scoreNames("KPS Holdings Group", "KPS Holding", "weak").match_type).toBeNull();
  });

  it("classifies by the backend thresholds", () => {
    expect(classify(1)).toBe("exact");
    expect(classify(0.93)).toBe("strong");
    expect(classify(0.86)).toBe("possible");
    expect(classify(0.84)).toBeNull();
  });
});
