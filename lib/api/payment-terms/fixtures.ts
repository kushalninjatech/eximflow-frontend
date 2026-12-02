import { DAY, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import { advancePercent, creditDays, describeTerm, type PaymentTerm, type TermComponent } from "./logic";

const term = (n: number, name: string, components: TermComponent[], extra: Partial<PaymentTerm> = {}): PaymentTerm => ({
  id: fixtureId(43, n),
  name,
  description: describeTerm(components),
  components: components.map((c) => ({ kind: c.kind, percent: String(c.percent), days: c.days ?? null, trigger: c.trigger ?? null, label: c.label ?? null })),
  advance_percent: advancePercent(components),
  credit_days: creditDays(components),
  archived_at: null,
  created_at: fromNow(-300 * DAY),
  updated_at: fromNow(-60 * DAY),
  version: 1,
  ...extra,
});

export function paymentTermFixtures(): PaymentTerm[] {
  return [
    term(1, "30% advance, 70% against BL copy", [{ kind: "advance", percent: "30" }, { kind: "milestone", percent: "70", label: "against copy of BL" }]),
    term(2, "LC at sight", [{ kind: "lc_sight", percent: "100" }]),
    term(3, "LC 90 days from BL", [{ kind: "lc_usance", percent: "100", days: 90, trigger: "bl_date" }]),
    term(4, "50% D/P, 50% D/A 90 days", [{ kind: "dp", percent: "50" }, { kind: "da", percent: "50", days: 90, trigger: "bl_date" }]),
    term(5, "Open account 60 days (EU distributors)", [{ kind: "open_account", percent: "100", days: 60, trigger: "invoice_date" }]),
    term(6, "100% advance", [{ kind: "advance", percent: "100" }]),
    term(7, "CAD (retired)", [{ kind: "dp", percent: "100" }], { archived_at: fromNow(-20 * DAY), version: 2 }),
  ];
}

/** How many parties use a term as their default (archive is refused while any do). */
export const TERM_USAGE: Record<string, number> = { [fixtureId(43, 2)]: 4, [fixtureId(43, 1)]: 6 };
