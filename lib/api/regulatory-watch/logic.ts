/** Pure regulatory-watch logic: value diffs, the approve guard, effective dates and grouping. */
import * as D from "@/lib/api/ai-admin/decimal";
import type { PackChangeProposal, ProposalStatus, ValueDiff, ValueType } from "./types";

const NUMERIC: readonly ValueType[] = ["decimal", "percent", "days", "months", "money"];

/** Word-level diff (longest common subsequence over words and the spaces between them). */
export function diffWords(a: string, b: string): { kind: "same" | "added" | "removed"; text: string }[] {
  const x = a.match(/\S+|\s+/g) ?? [];
  const y = b.match(/\S+|\s+/g) ?? [];
  const n = x.length;
  const m = y.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: { kind: "same" | "added" | "removed"; text: string }[] = [];
  const push = (kind: "same" | "added" | "removed", text: string) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      push("same", x[i]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) push("removed", x[i++]);
    else push("added", y[j++]);
  }
  while (i < n) push("removed", x[i++]);
  while (j < m) push("added", y[j++]);
  return out;
}

/** How the proposed value differs from today's, by value type. Numbers are compared exactly. */
export function diffValue(p: Pick<PackChangeProposal, "value_type" | "current_value" | "proposed_value">): ValueDiff {
  const from = p.current_value;
  const to = p.proposed_value;
  if (NUMERIC.includes(p.value_type) && D.isDecimal(to) && (from === null || D.isDecimal(from))) {
    if (from === null) return { kind: "numeric", from, to, delta: null, pct: null, direction: "new" };
    const places = Math.max(...[from, to].map((v) => (v.includes(".") ? v.split(".")[1].length : 0)));
    const delta = D.subtract(to, from, places);
    const pct = D.isZero(from) ? null : D.percent(delta, from.replace(/^-/, ""), 1);
    const c = D.compare(to, from);
    return { kind: "numeric", from, to, delta, pct, direction: c > 0 ? "up" : c < 0 ? "down" : "same" };
  }
  if (p.value_type === "list") {
    const a = (from ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    const b = to.split("\n").map((s) => s.trim()).filter(Boolean);
    return { kind: "list", added: b.filter((x) => !a.includes(x)), removed: a.filter((x) => !b.includes(x)), kept: b.filter((x) => a.includes(x)) };
  }
  return { kind: "text", parts: diffWords(from ?? "", to) };
}

/** Why approving would be refused (catalogue keys `purser.regwatch.blocked.<key>`), or null. */
export function approveBlocker(p: Pick<PackChangeProposal, "status" | "citations" | "second_opinion">, canManage: boolean, overrideNote?: string | null): "no_permission" | "decided" | "superseded" | "no_sources" | "quote_unverified" | "override_note" | null {
  if (!canManage) return "no_permission";
  if (p.status === "superseded") return "superseded";
  if (p.status !== "proposed") return "decided";
  if (!p.citations.length) return "no_sources";
  if (p.citations.some((c) => !c.quote_verified)) return "quote_unverified";
  if (!p.second_opinion.agrees && !overrideNote?.trim()) return "override_note";
  return null;
}

export function rejectProblem(reason: string): "empty" | "tooLong" | null {
  const r = reason.trim();
  if (!r) return "empty";
  if (r.length > 500) return "tooLong";
  return null;
}

/** Today in UTC as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Where the change sits in time: not yet in force, in force, or ended. */
export function effectiveState(p: Pick<PackChangeProposal, "effective_from" | "effective_to">, today = todayIso()): "future" | "in_force" | "ended" {
  if (p.effective_to && p.effective_to < today) return "ended";
  return p.effective_from > today ? "future" : "in_force";
}

/** Days until the change takes effect (0 or negative once in force). */
export function daysUntilEffective(p: Pick<PackChangeProposal, "effective_from">, today = todayIso()): number {
  return Math.round((Date.parse(`${p.effective_from}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** The status approving leads to: applied now if already in force, else approved until the date. */
export function statusAfterApproval(p: Pick<PackChangeProposal, "effective_from">, today = todayIso()): Extract<ProposalStatus, "approved" | "applied"> {
  return p.effective_from <= today ? "applied" : "approved";
}

export function statusTone(s: ProposalStatus): "warn" | "ok" | "neutral" | "block" {
  if (s === "proposed") return "warn";
  if (s === "approved" || s === "applied") return "ok";
  if (s === "rejected") return "block";
  return "neutral";
}

/** Proposals by pack, packs in alphabetical order, newest detection first inside each. */
export function groupByPack<T extends Pick<PackChangeProposal, "pack" | "pack_name" | "detected_at">>(items: readonly T[]): { pack: string; packName: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const p of items) map.set(p.pack, [...(map.get(p.pack) ?? []), p]);
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([pack, list]) => ({ pack, packName: list[0].pack_name, items: [...list].sort((a, b) => Date.parse(b.detected_at) - Date.parse(a.detected_at)) }));
}

export function countByStatus(items: readonly Pick<PackChangeProposal, "status">[]): Record<ProposalStatus, number> {
  const out: Record<ProposalStatus, number> = { proposed: 0, approved: 0, applied: 0, rejected: 0, superseded: 0 };
  for (const p of items) out[p.status] += 1;
  return out;
}
