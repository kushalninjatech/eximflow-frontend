/**
 * RPT-06 Receivables ageing on the real endpoint `GET /payments/ageing` (operationId `payments_ageing`,
 * response `AgeingReport`). The mock builds an `AgeingReport` from the synthetic invoices exactly as the backend
 * would; both modes then map it to report rows here and run the shared pipeline.
 */
import type { Schema } from "@/lib/api/core/typed";
import { AGEING_BUCKETS } from "./catalogue";
import { ageingBucket, compareExact, convertAmount, currencyScale, daysBetween, ratio, subExact, sumExact } from "./logic";
import type { EngineRow } from "./pipeline";
import type { FxRateUsed, Money } from "./types";

export type AgeingReport = Schema<"AgeingReport">;
type AgeingCurrency = Schema<"AgeingCurrency">;
type AgeingAmount = Schema<"AgeingAmount">;
type AgeingBucket = Schema<"AgeingBucket">;

export const AGEING_BUCKET_LABELS: Record<AgeingBucket, string> = { current: "Not due", "1_30": "1–30 days", "31_60": "31–60 days", "61_90": "61–90 days", "90_plus": "Over 90 days" };

export interface AgeingInvoice {
  buyer: { id: string; name: string };
  currency: string;
  total: string;
  paid: string;
  due: string;
  secured: boolean;
}

/** Build the `AgeingReport` the backend returns (group_by=buyer), from open invoices. Mock and tests only. */
export function buildAgeingReport(
  invoices: readonly AgeingInvoice[],
  opts: { today: string; timeZone: string; baseCurrency: string; amountsVisible: boolean; rateFor: (currency: string) => { rate: string; rate_date: string } | null; currency?: string | null; source?: Schema<"FxRateSource"> },
): AgeingReport {
  const open = invoices.filter((i) => compareExact(subExact(i.total, i.paid), "0") > 0 && (!opts.currency || i.currency === opts.currency));
  const byBuyer = new Map<string, { label: string; rows: AgeingInvoice[] }>();
  for (const inv of open) {
    const g = byBuyer.get(inv.buyer.id) ?? { label: inv.buyer.name, rows: [] };
    g.rows.push(inv);
    byBuyer.set(inv.buyer.id, g);
  }
  const rates: Schema<"AgeingRateUsed">[] = [];
  const missing = new Set<string>();
  const rateOf = (c: string) => {
    if (c === opts.baseCurrency) return "1";
    const r = opts.rateFor(c);
    if (!r) {
      missing.add(c);
      return null;
    }
    if (!rates.some((x) => x.currency === c)) rates.push({ currency: c, fx_rate_id: `fx_${c.toLowerCase()}`, inverse: false, rate: r.rate, rate_date: r.rate_date, source: opts.source ?? "reference" });
    return r.rate;
  };

  const currencyBlock = (rows: AgeingInvoice[], currency: string): AgeingCurrency => {
    const inCur = rows.filter((r) => r.currency === currency);
    const outstanding = (r: AgeingInvoice) => subExact(r.total, r.paid, currencyScale(currency));
    const buckets: AgeingAmount[] = AGEING_BUCKETS.map((b) => {
      const hits = inCur.filter((r) => ageingBucket(daysBetween(r.due, opts.today)) === b);
      return { bucket: b, label: AGEING_BUCKET_LABELS[b], count: hits.length, amount: opts.amountsVisible ? sumExact(hits.map(outstanding), currencyScale(currency)) : null };
    });
    const total = sumExact(inCur.map(outstanding), currencyScale(currency));
    const secured = sumExact(inCur.filter((r) => r.secured).map(outstanding), currencyScale(currency));
    return {
      currency,
      count: inCur.length,
      buckets,
      total: opts.amountsVisible ? total : null,
      secured: opts.amountsVisible ? secured : null,
      unsecured: opts.amountsVisible ? subExact(total, secured, currencyScale(currency)) : null,
    };
  };

  const baseBlock = (blocks: AgeingCurrency[]): Schema<"AgeingBase"> | null => {
    if (!opts.amountsVisible) return null;
    const scale = currencyScale(opts.baseCurrency);
    const conv = (amount: string | null, c: string) => {
      const r = rateOf(c);
      return amount === null || r === null ? null : convertAmount(amount, r, opts.baseCurrency);
    };
    if (blocks.some((b) => rateOf(b.currency) === null)) return null;
    return {
      currency: opts.baseCurrency,
      buckets: AGEING_BUCKETS.map((bk, i) => ({
        bucket: bk,
        label: AGEING_BUCKET_LABELS[bk],
        count: blocks.reduce((n, b) => n + b.buckets[i].count, 0),
        amount: sumExact(blocks.map((b) => conv(b.buckets[i].amount, b.currency)), scale),
      })),
      total: sumExact(blocks.map((b) => conv(b.total, b.currency)), scale),
      secured: sumExact(blocks.map((b) => conv(b.secured, b.currency)), scale),
      unsecured: sumExact(blocks.map((b) => conv(b.unsecured, b.currency)), scale),
    };
  };

  const groups: Schema<"AgeingGroup">[] = [...byBuyer.entries()]
    .map(([key, g]) => {
      const currencies = [...new Set(g.rows.map((r) => r.currency))].sort().map((c) => currencyBlock(g.rows, c));
      return { key, label: g.label, currencies, base: baseBlock(currencies) };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  const allCurrencies = [...new Set(open.map((r) => r.currency))].sort();
  const totals = allCurrencies.map((c) => currencyBlock(open, c));
  return {
    amounts_visible: opts.amountsVisible,
    as_of: opts.today,
    time_zone: opts.timeZone,
    base_currency: opts.baseCurrency,
    base: baseBlock(totals),
    buckets: AGEING_BUCKETS.map((b) => ({ code: b, label: AGEING_BUCKET_LABELS[b] })),
    group_by: "buyer",
    groups,
    missing_rates: [...missing].sort(),
    next_cursor: null,
    rates,
    totals,
  };
}

/** The FC → base rate an `AgeingRateUsed` describes (`inverse`: the rate is FC per 1 base). */
function baseRate(r: Schema<"AgeingRateUsed">): { rate: string; inverse: boolean } {
  return { rate: r.rate, inverse: r.inverse };
}

function toBaseAmount(amount: string | null, currency: string, report: Pick<AgeingReport, "rates" | "base_currency">): string | null {
  if (amount === null) return null;
  if (currency === report.base_currency) return amount;
  const used = report.rates.find((r) => r.currency === currency);
  if (!used) return null;
  const { rate, inverse } = baseRate(used);
  if (!inverse) return convertAmount(amount, rate, report.base_currency);
  // Inverse rates are FC per 1 base: divide (12 places, then round to the base currency's minor units).
  const per = ratio("1", rate, 12);
  return per === null ? null : convertAmount(amount, per, report.base_currency);
}

/**
 * `AgeingReport` → report rows: one row per buyer and currency, buckets in that currency, total in base at the
 * report's rates. `countryOf` adds the buyer's country when known (the mock knows; the endpoint doesn't say).
 */
export function ageingToRows(report: AgeingReport, countryOf: (buyerId: string) => string = () => ""): { rows: EngineRow[]; rates: FxRateUsed[]; missingRates: string[] } {
  const rows: EngineRow[] = [];
  for (const g of report.groups) {
    for (const c of g.currencies) {
      const money = (amount: string | null | undefined): Money | null => (amount === null || amount === undefined ? null : { amount, currency: c.currency });
      const bucket = (b: AgeingBucket) => c.buckets.find((x) => x.bucket === b);
      const overdue = c.buckets.some((x) => x.bucket !== "current" && x.count > 0);
      const worst = [...c.buckets].reverse().find((x) => x.count > 0)?.bucket ?? "current";
      const totalBase = toBaseAmount(c.total ?? null, c.currency, report);
      rows.push({
        id: `${g.key}:${c.currency}`,
        href: `/parties/${g.key}?tab=money`,
        tone: worst === "61_90" || worst === "90_plus" ? "block" : overdue ? "warn" : null,
        cells: {
          buyer: { id: g.key, name: g.label, country: countryOf(g.key) },
          currency: c.currency,
          invoices: c.count,
          current: money(bucket("current")?.amount),
          "1_30": money(bucket("1_30")?.amount),
          "31_60": money(bucket("31_60")?.amount),
          "61_90": money(bucket("61_90")?.amount),
          "90_plus": money(bucket("90_plus")?.amount),
          total: money(c.total),
          total_base: totalBase === null ? null : { amount: totalBase, currency: report.base_currency },
          secured: money(c.secured),
        },
        dims: { currency: c.currency, overdue_only: overdue, buyer: g.key },
        labels: { buyer: g.label, currency: c.currency },
      });
    }
  }
  return {
    rows,
    rates: report.rates.map((r) => ({ currency: r.currency, rate: r.rate, rate_date: r.rate_date, source: r.source })),
    missingRates: report.missing_rates,
  };
}
