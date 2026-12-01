/**
 * Rates with their uncertainty (ADR 0210 §6: "every rate carries its sample size and Wilson interval").
 * Mirrors backend `app/core/stats.py`. Statistics are not money, so floats are fine here; results are rounded
 * to four places and returned as decimal strings, the way the API sends them.
 */

export interface RateInterval {
  /** successes / n, "0.9731"; null when n = 0. */
  rate: string | null;
  lower: string | null;
  upper: string | null;
  n: number;
  successes: number;
}

const round4 = (x: number) => (Math.round(x * 10_000) / 10_000).toFixed(4);

/** Wilson score interval (95% by default, z = 1.96). */
export function wilson(successes: number, n: number, z = 1.96): RateInterval {
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(successes) || successes < 0 || successes > n) {
    throw new Error(`Invalid sample: ${successes}/${n}`);
  }
  if (n === 0) return { rate: null, lower: null, upper: null, n, successes };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { rate: round4(p), lower: round4(Math.max(0, centre - margin)), upper: round4(Math.min(1, centre + margin)), n, successes };
}

/** How sure we can be about a rate, in words a person reads: few samples is "early", wide intervals "rough". */
export type Certainty = "none" | "early" | "rough" | "solid";

export function certainty(r: Pick<RateInterval, "n" | "lower" | "upper">): Certainty {
  if (r.n === 0 || r.lower === null || r.upper === null) return "none";
  if (r.n < 30) return "early";
  return Number(r.upper) - Number(r.lower) > 0.1 ? "rough" : "solid";
}

/** Whether a sample is big and spread enough to publish (ADR 0210 §6). */
export function publishable(n: number, workspaces: number, days: number): boolean {
  return n >= 500 && workspaces >= 3 && days >= 30;
}
