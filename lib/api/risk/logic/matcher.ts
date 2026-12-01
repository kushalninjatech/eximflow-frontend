/**
 * Deterministic name matching, a compact port of the backend's `app/services/screening/matcher.py` (ADR 0234 §4).
 * The mock uses it so "Screen now" behaves like the API; the UI uses `normaliseName` to highlight what matched.
 * No model anywhere (hard rule 6).
 *
 * - names are NFKD-folded (accents dropped), lower-cased, punctuation removed, legal-form suffixes dropped;
 * - tokens pair one to one with their best partner: equal 1.0, Jaro-Winkler ≥ 0.90 for tokens of 4+ letters,
 *   or the same consonant skeleton with Jaro-Winkler ≥ 0.80 (0.92: Mohammed / Muhammad);
 * - generic business words weigh 0.25; Dice over weights; containment (one name wholly inside the other with ≥ 2
 *   distinctive tokens) scores 0.90 × coverage; the score is the larger;
 * - exact = 1.0, strong ≥ 0.92, possible ≥ 0.85, else no match.
 */
import type { MatchType } from "../types";

export const STRONG_AT = 0.92;
export const POSSIBLE_AT = 0.85;
const CONTAINMENT_FACTOR = 0.9;
const TOKEN_JW_AT = 0.9;
const SKELETON_JW_AT = 0.8;
const SKELETON_SIM = 0.92;
const MIN_FUZZY_LEN = 4;
const GENERIC_WEIGHT = 0.25;

/** Legal forms dropped before matching, from many jurisdictions. */
const LEGAL_FORMS = new Set([
  "ltd", "limited", "llc", "llp", "inc", "incorporated", "corp", "corporation", "co", "company", "plc", "pvt", "private",
  "gmbh", "ag", "kg", "ohg", "ug", "sa", "sas", "sarl", "srl", "spa", "bv", "nv", "oy", "ab", "as", "aps", "kk",
  "pte", "pty", "bhd", "sdn", "fze", "fzco", "fzc", "fzllc", "wll", "jsc", "ojsc", "pjsc", "ooo", "zao", "tbk", "cv",
  "ltda", "eireli", "me", "sl", "lda", "dmcc", "est", "establishment", "ou", "as", "sro", "zrt", "kft", "doo", "sp", "zoo", "ad", "ood", "eood",
]);

/** Generic business words: they still count, but at a quarter weight. */
const GENERIC = new Set([
  "trading", "trade", "traders", "international", "intl", "global", "general", "group", "holding", "holdings",
  "industries", "industry", "industrial", "import", "export", "exports", "imports", "enterprise", "enterprises",
  "services", "service", "logistics", "shipping", "commercial", "worldwide", "overseas", "products", "solutions",
  "the", "and", "of", "for", "de", "del", "la", "le", "al", "el", "van", "von", "der",
]);

export interface NormalisedName {
  original: string;
  tokens: string[];
}

/** Fold, lower-case, strip punctuation and legal forms. "Al-Noor Petrochemical Trading L.L.C." → [al, noor, petrochemical, trading]. */
/** Letters NFKD doesn't decompose. */
const FOLD: Record<string, string> = { ı: "i", ß: "ss", ø: "o", æ: "ae", œ: "oe", đ: "d", ð: "d", ł: "l", þ: "th", ħ: "h" };

export function normaliseName(name: string): NormalisedName {
  const folded = name
    .toLowerCase()
    .replace(/[ıßøæœđðłþħ]/g, (c) => FOLD[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    // Join dotted initials and abbreviations: "l.l.c." → "llc", "s.a." → "sa".
    .replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, ""))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const tokens = folded.split(/\s+/).filter((t) => t && !LEGAL_FORMS.has(t));
  return { original: name, tokens };
}

export function jaroWinkler(a: string, b: string, prefixScale = 0.1): number {
  if (a === b) return 1;
  const la = a.length;
  const lb = b.length;
  if (!la || !lb) return 0;
  const window = Math.max(Math.floor(Math.max(la, lb) / 2) - 1, 0);
  const aFlags = new Array<boolean>(la).fill(false);
  const bFlags = new Array<boolean>(lb).fill(false);
  let matchesCount = 0;
  for (let i = 0; i < la; i++) {
    const lo = Math.max(0, i - window);
    const hi = Math.min(lb, i + window + 1);
    for (let j = lo; j < hi; j++) {
      if (!bFlags[j] && b[j] === a[i]) {
        aFlags[i] = bFlags[j] = true;
        matchesCount++;
        break;
      }
    }
  }
  if (!matchesCount) return 0;
  const aSeq = [...a].filter((_, i) => aFlags[i]);
  const bSeq = [...b].filter((_, j) => bFlags[j]);
  let transpositions = 0;
  for (let k = 0; k < aSeq.length; k++) if (aSeq[k] !== bSeq[k]) transpositions++;
  transpositions /= 2;
  const jaro = (matchesCount / la + matchesCount / lb + (matchesCount - transpositions) / matchesCount) / 3;
  let prefix = 0;
  for (let k = 0; k < Math.min(4, la, lb); k++) {
    if (a[k] !== b[k]) break;
    prefix++;
  }
  return jaro + prefix * prefixScale * (1 - jaro);
}

/** Consonant skeleton: first letter kept, vowels and h/w/y dropped, doubles collapsed ("mohammed" → "mmd"). */
export function skeleton(token: string): string {
  if (!token) return "";
  const rest = token.slice(1).replace(/[aeiouhwy]/g, "");
  return (token[0] + rest).replace(/(.)\1+/g, "$1");
}

export function tokenSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < MIN_FUZZY_LEN || b.length < MIN_FUZZY_LEN) return 0;
  const jw = jaroWinkler(a, b);
  if (jw >= TOKEN_JW_AT) return jw;
  if (skeleton(a) === skeleton(b) && jw >= SKELETON_JW_AT) return SKELETON_SIM;
  return 0;
}

const weight = (t: string) => (GENERIC.has(t) ? GENERIC_WEIGHT : 1);

export interface Score {
  value: number;
  match_type: MatchType | null;
}

export function classify(value: number): MatchType | null {
  if (value >= 1) return "exact";
  if (value >= STRONG_AT) return "strong";
  if (value >= POSSIBLE_AT) return "possible";
  return null;
}

/** Compare two names, word order free. 0..1 plus the match type. */
export function scoreNames(query: string | NormalisedName, candidate: string | NormalisedName, aliasStrength: "strong" | "weak" = "strong"): Score {
  const q = typeof query === "string" ? normaliseName(query) : query;
  const c = typeof candidate === "string" ? normaliseName(candidate) : candidate;
  if (!q.tokens.length || !c.tokens.length) return { value: 0, match_type: null };
  const sameSorted = [...q.tokens].sort().join(" ") === [...c.tokens].sort().join(" ");
  const sameJoined = q.tokens.join("") === c.tokens.join("");
  if (sameSorted || sameJoined) return { value: 1, match_type: "exact" };
  // Weak ("low quality") aliases count only when the names are the same after normalisation.
  if (aliasStrength === "weak") return { value: 0, match_type: null };

  const used = new Set<number>();
  let matchedWeight = 0;
  let distinctivePairs = 0;
  let pairs = 0;
  let simSum = 0;
  for (const qt of q.tokens) {
    let best = 0;
    let bestIdx = -1;
    c.tokens.forEach((ct, idx) => {
      if (used.has(idx)) return;
      const s = tokenSimilarity(qt, ct);
      if (s > best) {
        best = s;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0 && best > 0) {
      used.add(bestIdx);
      matchedWeight += 2 * Math.min(weight(qt), weight(c.tokens[bestIdx])) * best;
      pairs++;
      simSum += best;
      if (!GENERIC.has(qt)) distinctivePairs++;
    }
  }
  const qWeight = q.tokens.reduce((s, t) => s + weight(t), 0);
  const cWeight = c.tokens.reduce((s, t) => s + weight(t), 0);
  const dice = matchedWeight / (qWeight + cWeight);

  // Containment: the shorter name is wholly inside the longer one ("Acme Petrochemical" in "Acme Petrochemical
  // Industries Kish") with at least two distinctive tokens paired.
  let containment = 0;
  if (distinctivePairs >= 2 && pairs === Math.min(q.tokens.length, c.tokens.length)) containment = CONTAINMENT_FACTOR * (simSum / pairs);
  const value = Math.min(0.999, Math.max(dice, containment));
  return { value, match_type: classify(value) };
}

/** Score as the API sends it: a 2-place decimal string ("0.94"). */
export function scoreString(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}
