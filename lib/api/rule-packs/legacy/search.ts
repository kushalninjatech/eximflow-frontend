import type { Rule, RuleInput, RulePackSummary } from "./types";

const words = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const hits = (text: string, q: string) => {
  const w = words(q);
  const t = text.toLowerCase();
  return w.every((x) => t.includes(x));
};

/** A pack matches on its own text: name, kind, country, description and where it applies. */
export function packMatches(p: RulePackSummary, q: string): boolean {
  return hits([p.name, p.kind_label, p.country.name, p.country.code === "_global" ? "global default" : p.country.code, p.description, ...p.scope].join(" "), q);
}

/** A rule matches on its document, condition, issuer and deadline anchor. */
export function ruleMatches(r: Rule | RuleInput, q: string): boolean {
  return hits([r.document, r.condition, r.issuer, r.anchor].join(" "), q);
}

export const isSearch = (q: string) => words(q).length > 0;
