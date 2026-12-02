/**
 * The backend's `_reprice` for mock records: recompute every stored amount on a quotation or
 * sales-order header and its lines from their inputs. Shared by the fixtures and the mock writes.
 */
import { reprice } from "../pricing";
import type { IncotermCode } from "../incoterms";
import { guarded } from "./errors";

export interface PricedHeaderFields {
  currency: string;
  incoterm: IncotermCode | null;
  freight_amount: string | null;
  insurance_amount: string | null;
  insurance_rate_pct: string | null;
  insurance_cover_pct: string;
  discount_pct: string | null;
  discount_amount: string | null;
  pricing_status: "complete" | "incomplete";
  pricing_missing: string[];
  subtotal_amount: string | null;
  discount_total: string | null;
  goods_amount: string | null;
  insurance_total: string | null;
  total_amount: string | null;
  cost_total?: string | null;
  margin_amount?: string | null;
  margin_pct?: string | null;
  minor_units: number;
}

export interface PricedLineFields {
  quantity: string;
  unit_price: string | null;
  discount_pct: string;
  unit_cost?: string | null;
  line_amount: string | null;
  line_discount: string | null;
  line_total: string | null;
}

/** Reprice in place (returns new objects). Inconsistent input throws the API's 422. */
export function applyPricing<H extends PricedHeaderFields, L extends PricedLineFields>(header: H, lines: L[]): { header: H; lines: L[] } {
  const r = guarded(() =>
    reprice({
      currency: header.currency,
      incoterm: header.incoterm,
      lines: lines.map((l) => ({ quantity: l.quantity, unit_price: l.unit_price, discount_pct: l.discount_pct, unit_cost: l.unit_cost ?? null })),
      freight: header.freight_amount,
      insurance: header.insurance_amount,
      insurance_rate_pct: header.insurance_rate_pct,
      insurance_cover_pct: header.insurance_cover_pct,
      discount_pct: header.discount_pct,
      discount_amount: header.discount_amount,
    }),
  );
  const { lines: lineAmounts, ...amounts } = r;
  return {
    header: { ...header, ...amounts },
    lines: lines.map((l, i) => ({ ...l, ...lineAmounts[i] })),
  };
}

/** Normalise a number-or-string input from a request body to the API's decimal string. */
export function decText(v: number | string | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  return String(v);
}
