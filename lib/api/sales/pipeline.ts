/**
 * Sales pipeline (SAL-01): enquiries, quotations and sales orders by stage, with counts and value in
 * the workspace's base currency (`GET /orders/pipeline`). Cards on the board come from each list's
 * `group_by=stage` board; this endpoint gives the column heads and totals.
 */
import { callOp } from "@/lib/api/core/ops";
import { defineMockOp } from "@/lib/api/core/ops";
import type { Money, Tone } from "@/lib/api/core/types";
import { dec, Dec, sum } from "./decimal";
import { minorUnits } from "./currency";
import { mocked, switchable } from "./adapter";
import { USD_PER } from "./fixtures/directory";
import { salesDb, todayIso } from "./mock/db";
import { PIPELINE_CLOSED, PIPELINE_LABELS, PIPELINE_OPEN, QUOTATION_LIVE, statusLabel, type PipelineKind } from "./states";
import type { Pipeline, PipelineGroup, PipelineQuery, PipelineStage } from "./types";

export interface PipelineApi {
  get(query?: PipelineQuery): Promise<Pipeline>;
}

export const pipelineHttp: PipelineApi = {
  get: (query) => callOp("get_sales_pipeline", { query }),
};

/* ------------------------------------------------------------------ mock */

const KINDS: PipelineKind[] = ["requirement", "quotation", "sales_order"];

interface Stat {
  status: string;
  currency: string | null;
  amount: string | null;
}

function stats(kind: PipelineKind, customerId?: string | null): Stat[] {
  const d = salesDb();
  const mine = (c: string | null) => !customerId || c === customerId;
  if (kind === "requirement") return d.requirements.list({ filter: (r) => mine(r.customer_id) }).map((r) => ({ status: r.status, currency: null, amount: null }));
  if (kind === "quotation") return d.quotations.list({ filter: (q) => mine(q.customer_id) && QUOTATION_LIVE.has(q.status) }).map((q) => ({ status: q.status, currency: q.currency, amount: q.total_amount }));
  return d.salesOrders.list({ filter: (s) => mine(s.customer_id) }).map((s) => ({ status: s.status, currency: s.currency, amount: s.total_amount }));
}

/** 1 `currency` = rate × base (mock FX table). */
function rateToBase(currency: string, base: string): string | null {
  const a = USD_PER[currency];
  const b = USD_PER[base];
  return a && b ? dec(a).div(b).round(6).toString() : null;
}

export function mockPipeline(query: PipelineQuery = {}): Pipeline {
  const base = salesDb().settings.baseCurrency;
  const baseDigits = minorUnits(base) ?? 2;
  const used = new Set<string>();
  const groups: PipelineGroup[] = KINDS.map((kind) => {
    const statuses = [...PIPELINE_OPEN[kind], ...(query.include_closed ? PIPELINE_CLOSED[kind] : [])];
    const rows = stats(kind, query.customer_id);
    const stages: PipelineStage[] = statuses.map((status) => {
      const mine = rows.filter((r) => r.status === status);
      const totals = new Map<string, Dec>();
      for (const r of mine) if (r.currency && r.amount) totals.set(r.currency, (totals.get(r.currency) ?? Dec.ZERO).add(r.amount));
      let value = Dec.ZERO;
      const unconverted: string[] = [];
      for (const [cur, amount] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
        if (cur !== base) used.add(cur);
        const rate = cur === base ? "1" : rateToBase(cur, base);
        if (rate === null) unconverted.push(cur);
        else value = value.add(amount.mul(rate).round(baseDigits));
      }
      return {
        kind,
        status,
        label: statusLabel(status),
        count: mine.length,
        totals: [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: amount.toFixed(minorUnits(currency) ?? 2) })),
        value_base: totals.size ? value.toFixed(baseDigits) : null,
        unconverted,
      };
    });
    const valued = stages.filter((s) => s.value_base !== null).map((s) => s.value_base as string);
    return {
      kind,
      label: PIPELINE_LABELS[kind],
      count: stages.reduce((n, s) => n + s.count, 0),
      value_base: valued.length ? sum(valued).toFixed(baseDigits) : null,
      unconverted: [...new Set(stages.flatMap((s) => s.unconverted))].sort(),
      stages,
    };
  });
  const fx = [...used]
    .sort()
    .map((currency) => ({ currency, rate: rateToBase(currency, base) }))
    .filter((r): r is { currency: string; rate: string } => r.rate !== null)
    .map((r) => ({ ...r, rate_date: todayIso(), rate_id: null }));
  return { as_of: todayIso(), base_currency: base, fx, groups };
}

export const pipelineMock: PipelineApi = { get: (query) => mocked(() => mockPipeline(query)) };

export const pipelineApi: PipelineApi = switchable({ mock: pipelineMock, http: pipelineHttp });

let registered = false;
export function registerPipelineMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("get_sales_pipeline", (init) => pipelineMock.get(init.query));
}
registerPipelineMockOps();

/* ------------------------------------------------------------------ view model */

export interface PipelineColumn {
  kind: PipelineKind;
  status: string;
  label: string;
  count: number;
  /** Value in the base currency; null for enquiries (no amounts) and empty stages. */
  value: Money | null;
  /** Totals per currency (shown on hover / in the column head). */
  totals: Money[];
  /** Currencies without an FX rate: their amounts aren't in `value` (say so, never guess). */
  unconverted: string[];
  closed: boolean;
}

export interface PipelineView {
  base: string;
  asOf: string;
  columns: PipelineColumn[];
  groups: { kind: PipelineKind; label: string; count: number; value: Money | null; unconverted: string[] }[];
  /** Win rates over closed records (needs `include_closed`); null without decided records. */
  conversion: { enquiryToWon: number | null; quotationAccepted: number | null };
  fxNote: string | null;
}

export function pipelineView(p: Pipeline): PipelineView {
  const money = (amount: string | null): Money | null => (amount === null ? null : { amount, currency: p.base_currency });
  const columns = p.groups.flatMap((g) =>
    g.stages.map((s) => ({
      kind: g.kind,
      status: s.status,
      label: s.label,
      count: s.count,
      value: money(s.value_base),
      totals: s.totals.map((t) => ({ amount: t.amount, currency: t.currency })),
      unconverted: s.unconverted,
      closed: PIPELINE_CLOSED[g.kind].includes(s.status),
    })),
  );
  const count = (kind: PipelineKind, status: string) => p.groups.find((g) => g.kind === kind)?.stages.find((s) => s.status === status)?.count ?? 0;
  const rate = (won: number, lost: number) => (won + lost > 0 ? Math.round((won / (won + lost)) * 1000) / 1000 : null);
  const unconverted = [...new Set(p.groups.flatMap((g) => g.unconverted))];
  return {
    base: p.base_currency,
    asOf: p.as_of,
    columns,
    groups: p.groups.map((g) => ({ kind: g.kind, label: g.label, count: g.count, value: money(g.value_base), unconverted: g.unconverted })),
    conversion: {
      enquiryToWon: rate(count("requirement", "won"), count("requirement", "lost")),
      quotationAccepted: rate(count("quotation", "accepted"), count("quotation", "rejected") + count("quotation", "expired")),
    },
    fxNote: unconverted.length ? `Not in the ${p.base_currency} totals: ${unconverted.join(", ")} (no exchange rate recorded).` : null,
  };
}

/** Column tone: colour only for meaning — drafts waiting on us warn, done is ok. */
export function columnTone(c: Pick<PipelineColumn, "kind" | "status">): Tone {
  if (c.kind === "quotation" && c.status === "draft") return "warn";
  if (c.kind === "requirement" && c.status === "new") return "info";
  if (c.status === "won" || c.status === "accepted" || c.status === "shipped") return "ok";
  return "neutral";
}
