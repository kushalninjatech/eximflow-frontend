import { dayFromNow, fromNow, DAY } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import type { FxRate, FxRateSource } from "./logic";

/** Synthetic rates for the last two weeks (the values are illustrative, not market data). */
export function fxRateFixtures(): FxRate[] {
  const series: [string, string, FxRateSource, number[]][] = [
    ["USD", "INR", "bank", [83.12, 83.18, 83.25, 83.21, 83.3, 83.33, 83.29, 83.35]],
    ["EUR", "INR", "bank", [89.9, 90.05, 90.12, 89.98, 90.2, 90.31, 90.27, 90.4]],
    ["AED", "INR", "reference", [22.63, 22.65, 22.67, 22.66, 22.68, 22.69, 22.68, 22.7]],
    ["USD", "BRL", "reference", [5.42, 5.44, 5.41, 5.46, 5.45, 5.47, 5.49, 5.48]],
    ["USD", "KES", "reference", [129.1, 129.3, 129.25, 129.4, 129.5, 129.45, 129.6, 129.55]],
    ["USD", "VND", "reference", [25310, 25325, 25340, 25330, 25355, 25360, 25372, 25380]],
    ["EUR", "USD", "manual", [1.081, 1.083, 1.082, 1.085, 1.084, 1.086, 1.085, 1.087]],
  ];
  let n = 0;
  const out: FxRate[] = [];
  for (const [base, quote, source, values] of series) {
    values.forEach((v, i) => {
      const daysAgo = (values.length - 1 - i) * 2;
      out.push({ id: fixtureId(42, ++n), base, quote, source, rate: v.toFixed(8), rate_date: dayFromNow(-daysAgo), created_at: fromNow(-daysAgo * DAY), archived_at: null, version: 1 });
    });
  }
  out.push({ id: fixtureId(42, ++n), base: "USD", quote: "INR", source: "manual", rate: "8.33300000", rate_date: dayFromNow(-20), created_at: fromNow(-20 * DAY), archived_at: fromNow(-19 * DAY), version: 2 });
  return out;
}

/** Rates a payment match used (cannot change until the match is undone): the latest USD/INR bank rate. */
export const USED_RATES: Record<string, string[]> = { [fixtureId(42, 7)]: ["RCP-0231", "RCP-0233"] };
