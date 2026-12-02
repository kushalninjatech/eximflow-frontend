/**
 * Structured payment terms (SET-10, QUO-02, SO-02a; backend `core/payment_terms.py`): components whose
 * percentages add up to exactly 100, their wording on documents, advance share and credit period, and the
 * due dates they create.
 */
import type { Schema } from "@/lib/api/core/typed";
import { add, cmp, isDecimal, mul, trimDecimal } from "@/lib/api/setup/decimal";

export type PaymentTerm = Schema<"PaymentTermRead">;
export type PaymentTermCreate = Schema<"PaymentTermCreate">;
export type PaymentTermUpdate = Schema<"PaymentTermUpdate">;
export type TermComponent = Schema<"PaymentTermComponentIn">;
export type TermKind = Schema<"PaymentTermKind">;
export type TermTrigger = Schema<"PaymentTermTrigger">;

export const KIND_NAMES: Record<TermKind, string> = { advance: "advance", lc_sight: "LC at sight", lc_usance: "LC usance", dp: "D/P", da: "D/A", open_account: "open account", milestone: "" };
export const KIND_LABELS: Record<TermKind, string> = { advance: "Advance", lc_sight: "LC at sight", lc_usance: "LC usance", dp: "Documents against payment (D/P)", da: "Documents against acceptance (D/A)", open_account: "Open account", milestone: "Milestone" };
export const TRIGGER_NAMES: Record<TermTrigger, string> = { order: "order", bl_date: "BL date", invoice_date: "invoice date", sight: "sight", arrival: "arrival", delivery: "delivery" };
/** Kinds that need days, with their default trigger. */
export const NEEDS_DAYS: Partial<Record<TermKind, TermTrigger>> = { lc_usance: "bl_date", da: "bl_date", open_account: "invoice_date" };
export const NO_DAYS: readonly TermKind[] = ["lc_sight", "dp"];

export const TERM_MESSAGES = {
  percent: "Each part of a payment term needs a percentage between 0 and 100.",
  days_required: "LC usance, D/A and open account need a number of days.",
  days_not_allowed: "LC at sight and D/P are paid on presentation: remove the days.",
  label_required: "Describe each milestone.",
  total: "The parts of a payment term must add up to 100%.",
  empty: "Add at least one part to the payment term.",
} as const;
export type TermProblem = keyof typeof TERM_MESSAGES;

export function componentProblem(c: TermComponent): TermProblem | null {
  if (!isDecimal(c.percent) || cmp(c.percent, 0) <= 0 || cmp(c.percent, 100) > 0) return "percent";
  if (NEEDS_DAYS[c.kind] && !c.days) return "days_required";
  if (NO_DAYS.includes(c.kind) && c.days) return "days_not_allowed";
  if (c.kind === "milestone" && !c.label?.trim()) return "label_required";
  return null;
}

export function componentsProblem(components: readonly TermComponent[]): TermProblem | null {
  if (!components.length) return "empty";
  for (const c of components) {
    const p = componentProblem(c);
    if (p) return p;
  }
  return cmp(add(...components.map((c) => c.percent)), 100) === 0 ? null : "total";
}

/** What's left to allocate ("30" when the parts add up to 70). Negative when over 100. */
export function remainingPercent(components: readonly Pick<TermComponent, "percent">[]): string {
  const valid = components.filter((c) => isDecimal(c.percent)).map((c) => c.percent);
  return trimDecimal(add("100", ...valid.map((p) => `-${String(p).replace(/^-/, "")}`)));
}

const pct = (v: string | number) => `${trimDecimal(String(v))}%`;

export function describeComponent(c: Pick<TermComponent, "kind" | "percent" | "days" | "trigger" | "label">): string {
  if (c.kind === "milestone") return `${pct(c.percent)} ${(c.label ?? "").trim()}`;
  const parts = [pct(c.percent), KIND_NAMES[c.kind]];
  if (c.days) parts.push(`${c.days} days from ${TRIGGER_NAMES[c.trigger ?? NEEDS_DAYS[c.kind] ?? "invoice_date"]}`);
  else if (c.kind === "advance" && c.trigger && c.trigger !== "order") parts.push(`before ${TRIGGER_NAMES[c.trigger]}`);
  return parts.join(" ");
}

/** The wording printed on documents when nobody wrote their own (backend `describe`). */
export function describeTerm(components: readonly Pick<TermComponent, "kind" | "percent" | "days" | "trigger" | "label">[]): string {
  return components.map(describeComponent).join("; ").slice(0, 500);
}

export function advancePercent(components: readonly Pick<TermComponent, "kind" | "percent">[]): string {
  const adv = components.filter((c) => c.kind === "advance").map((c) => c.percent);
  return adv.length ? add(...adv) : "0";
}

export function creditDays(components: readonly Pick<TermComponent, "days">[]): number | null {
  const days = components.map((c) => c.days).filter((d): d is number => !!d);
  return days.length ? Math.max(...days) : null;
}

export interface Instalment {
  label: string;
  percent: string;
  amount: string;
  /** YYYY-MM-DD when the trigger date is known; null otherwise (e.g. "on sight"). */
  due: string | null;
}

function plusDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Split an amount into the term's instalments in exact decimals; the last part absorbs rounding so the
 * parts always add up to the total. Due dates come from the known trigger dates.
 */
export function instalments(components: readonly TermComponent[], total: string, decimals: number, dates: Partial<Record<TermTrigger, string>> = {}): Instalment[] {
  let allocated = "0";
  return components.map((c, i) => {
    const last = i === components.length - 1;
    const amount = last ? add(total, `-${allocated}`) : mul(total, mul(c.percent, "0.01"), decimals);
    allocated = add(allocated, amount);
    const trigger = c.trigger ?? NEEDS_DAYS[c.kind] ?? (c.kind === "advance" ? "order" : null);
    const base = trigger ? dates[trigger] : undefined;
    return { label: describeComponent(c), percent: trimDecimal(String(c.percent)), amount: mul(amount, "1", decimals), due: base ? plusDays(base, c.days ?? 0) : null };
  });
}

/** Common terms to start from ("Add a common term"). */
export const TERM_PRESETS: { name: string; components: TermComponent[] }[] = [
  { name: "100% advance", components: [{ kind: "advance", percent: "100" }] },
  { name: "30% advance, 70% against BL copy", components: [{ kind: "advance", percent: "30" }, { kind: "milestone", percent: "70", label: "against copy of BL" }] },
  { name: "LC at sight", components: [{ kind: "lc_sight", percent: "100" }] },
  { name: "LC 90 days from BL", components: [{ kind: "lc_usance", percent: "100", days: 90, trigger: "bl_date" }] },
  { name: "D/P at sight", components: [{ kind: "dp", percent: "100" }] },
  { name: "D/A 60 days", components: [{ kind: "da", percent: "100", days: 60, trigger: "bl_date" }] },
  { name: "Open account 30 days", components: [{ kind: "open_account", percent: "100", days: 30, trigger: "invoice_date" }] },
];
