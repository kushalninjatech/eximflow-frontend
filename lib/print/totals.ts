/**
 * Totals for commercial documents, exact to the currency's minor units: each line is rounded first (what the
 * buyer can check with a calculator), then summed; charges, taxes and discounts follow; an advance reduces the
 * balance but not the document total.
 */
import { add, lineAmount, minorUnits, round, sum } from "./decimal";
import type { Charge, CommercialDoc, PackingLine, Quantity } from "./types";

export interface CommercialTotals {
  lineAmounts: string[];
  subtotal: string;
  charges: Charge[];
  total: string;
  advance?: Charge;
  balance: string;
  /** Quantity totals per unit, in first-seen order ("18.400 MT", "80 drums"). */
  quantities: Quantity[];
}

function places(v: string): number {
  return v.split(".")[1]?.length ?? 0;
}

/** Sum quantities per unit, keeping the most decimal places seen for that unit. */
export function sumQuantities(qs: Quantity[]): Quantity[] {
  const order: string[] = [];
  const acc = new Map<string, { value: string; places: number }>();
  for (const q of qs) {
    const cur = acc.get(q.unit);
    if (!cur) {
      order.push(q.unit);
      acc.set(q.unit, { value: q.value, places: places(q.value) });
    } else acc.set(q.unit, { value: add(cur.value, q.value), places: Math.max(cur.places, places(q.value)) });
  }
  return order.map((unit) => {
    const v = acc.get(unit)!;
    return { unit, value: round(v.value, v.places) };
  });
}

export function commercialTotals(doc: Pick<CommercialDoc, "lines" | "charges" | "currency">): CommercialTotals {
  const digits = minorUnits(doc.currency);
  const lineAmounts = doc.lines.map((l) => lineAmount(l.quantity.value, l.unitPrice, doc.currency));
  const subtotal = round(sum(lineAmounts), digits);
  const charges = doc.charges.filter((c) => c.kind !== "advance").map((c) => ({ ...c, amount: round(c.amount, digits) }));
  const advanceCharge = doc.charges.find((c) => c.kind === "advance");
  const advance = advanceCharge ? { ...advanceCharge, amount: round(advanceCharge.amount, digits) } : undefined;
  const total = round(sum([subtotal, ...charges.map((c) => c.amount)]), digits);
  const balance = advance ? round(add(total, advance.amount), digits) : total;
  return { lineAmounts, subtotal, charges, total, advance, balance, quantities: sumQuantities(doc.lines.map((l) => l.quantity)) };
}

/** Running sum of line amounts over rows [0, upTo) — the "Carried forward" figure. */
export function runningTotal(lineAmounts: string[], upTo: number, currency: string): string {
  return round(sum(lineAmounts.slice(0, upTo)), minorUnits(currency));
}

export interface PackingTotals {
  packages: number;
  netKg: string;
  grossKg: string;
  cbm: string;
}

export function packingTotals(lines: Pick<PackingLine, "packageCount" | "netKg" | "grossKg" | "cbm">[], upTo = lines.length): PackingTotals {
  const slice = lines.slice(0, upTo);
  return {
    packages: slice.reduce((s, l) => s + l.packageCount, 0),
    netKg: round(sum(slice.map((l) => l.netKg)), 3),
    grossKg: round(sum(slice.map((l) => l.grossKg)), 3),
    cbm: round(sum(slice.map((l) => l.cbm)), 3),
  };
}
