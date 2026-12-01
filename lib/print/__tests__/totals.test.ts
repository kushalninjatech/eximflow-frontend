import { describe, expect, it } from "vitest";
import { declarationsFor, letterheadIds } from "../packs";
import { ALL_SAMPLES, findSample } from "../samples";
import { commercialTotals, packingTotals, runningTotal, sumQuantities } from "../totals";
import type { CommercialDoc } from "../types";

describe("commercial totals", () => {
  const doc: Pick<CommercialDoc, "lines" | "charges" | "currency"> = {
    currency: "USD",
    lines: [
      { description: "A", quantity: { value: "16.000", unit: "MT" }, unitPrice: "1685.50" },
      { description: "B", quantity: { value: "4.000", unit: "MT" }, unitPrice: "2140.00" },
      { description: "C", quantity: { value: "2.500", unit: "MT" }, unitPrice: "2395.75" },
      { description: "D", quantity: { value: "80", unit: "drums" }, unitPrice: "0.333" },
    ],
    charges: [
      { kind: "freight", amount: "1850" },
      { kind: "discount", amount: "-100.005" },
      { kind: "advance", amount: "-10000" },
    ],
  };

  it("rounds each line, then sums exactly", () => {
    const t = commercialTotals(doc);
    expect(t.lineAmounts).toEqual(["26968.00", "8560.00", "5989.38", "26.64"]);
    expect(t.subtotal).toBe("41544.02");
    expect(t.charges.map((c) => c.amount)).toEqual(["1850.00", "-100.01"]);
    expect(t.total).toBe("43294.01");
    expect(t.advance?.amount).toBe("-10000.00");
    expect(t.balance).toBe("33294.01");
  });

  it("sums quantities per unit", () => {
    expect(sumQuantities(doc.lines.map((l) => l.quantity))).toEqual([
      { unit: "MT", value: "22.500" },
      { unit: "drums", value: "80" },
    ]);
  });

  it("carries a running total forward", () => {
    const t = commercialTotals(doc);
    expect(runningTotal(t.lineAmounts, 2, "USD")).toBe("35528.00");
    expect(runningTotal(t.lineAmounts, 0, "USD")).toBe("0.00");
  });

  it("uses the currency's minor units (JPY 0, KWD 3)", () => {
    expect(commercialTotals({ currency: "JPY", lines: [{ description: "x", quantity: { value: "3", unit: "pcs" }, unitPrice: "333.5" }], charges: [] }).total).toBe("1001");
    expect(commercialTotals({ currency: "KWD", lines: [{ description: "x", quantity: { value: "3", unit: "pcs" }, unitPrice: "1.0005" }], charges: [] }).total).toBe("3.002");
  });
});

describe("packing totals", () => {
  it("sums packages and weights", () => {
    const lines = [
      { packageCount: 4, netKg: "760.000", grossKg: "834.000", cbm: "1.160" },
      { packageCount: 2, netKg: "2000.000", grossKg: "2064.000", cbm: "3.360" },
    ];
    expect(packingTotals(lines)).toEqual({ packages: 6, netKg: "2760.000", grossKg: "2898.000", cbm: "4.520" });
    expect(packingTotals(lines, 1).packages).toBe(4);
  });
});

describe("pack declarations", () => {
  it("India: LUT without IGST, or IGST paid", () => {
    expect(declarationsFor("IN", "commercial-invoice", { igstPaid: false, params: { arn: "AD1", lutDate: "2026-04-01" } }).map((d) => d.code)).toEqual(["in.lut", "in.rodtep", "gen.true-correct"]);
    expect(declarationsFor("IN", "commercial-invoice", { igstPaid: true }).map((d) => d.code)).toEqual(["in.igst", "in.rodtep", "gen.true-correct"]);
    expect(declarationsFor("IN", "commercial-invoice", { igstPaid: false, params: { arn: "AD1", lutDate: "x" } })[0].params).toEqual({ arn: "AD1", lutDate: "x" });
  });

  it("US EAR statement only when controlled; unknown packs print none", () => {
    expect(declarationsFor("US", "commercial-invoice", { usControlled: true }).map((d) => d.code)).toContain("us.ear");
    expect(declarationsFor("US", "commercial-invoice").map((d) => d.code)).not.toContain("us.ear");
    expect(declarationsFor("ZZ", "commercial-invoice")).toEqual([]);
  });

  it("orders letterhead registrations by the pack", () => {
    expect(letterheadIds("IN", [{ scheme: "PAN", value: "1" }, { scheme: "IEC", value: "2" }, { scheme: "GSTIN", value: "3" }]).map((i) => i.scheme)).toEqual(["GSTIN", "IEC", "PAN"]);
  });
});

describe("samples", () => {
  it("cover every kind from many countries and every document language", () => {
    const kinds = new Set(ALL_SAMPLES.map((s) => s.data.kind));
    expect(kinds.size).toBe(20);
    const langs = new Set(ALL_SAMPLES.map((s) => s.data.lang));
    expect([...langs].sort()).toEqual(["ar", "de", "en", "es", "fr", "pt", "zh"]);
    const packs = new Set(ALL_SAMPLES.map((s) => s.data.issuer.pack));
    expect(packs.size).toBeGreaterThanOrEqual(6);
    expect(new Set(ALL_SAMPLES.map((s) => s.id)).size).toBe(ALL_SAMPLES.length);
  });

  it("finds a sample by kind and id", () => {
    expect(findSample("commercial-invoice", "ci-in-de-0042")?.data.number).toBe("EXP/26-27/0042");
    expect(findSample("quotation", "ci-in-de-0042")).toBeUndefined();
  });
});
