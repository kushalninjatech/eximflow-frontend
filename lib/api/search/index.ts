"use client";

/**
 * Record search (SH-03, SH-04): GET /search?q=&types= (cursor pages) and GET /lookup?ref= (exact numbers:
 * EXP-0418, QT-26-114, MSCU 123456-7, BL and export-declaration numbers). http: typed operations; mock: an
 * in-memory index of synthetic records.
 */
import { useQuery } from "@tanstack/react-query";
import { callOp, defineMockOp, mockPage, mockResponse, opKey } from "@/lib/api/core";
import { useInfiniteOp, useOp } from "@/lib/api/core/hooks";
import { SEARCH_INDEX, TYPE_LABEL, type IndexedRecord, type SearchHit, type SubjectType } from "./fixtures";

export type { SearchHit, SubjectType } from "./fixtures";
export { TYPE_LABEL } from "./fixtures";

/** Upper-case and drop spaces, dashes, dots and slashes: "mscu 123456-7" ≡ "MSCU1234567". */
export function normaliseRef(s: string): string {
  return s.toUpperCase().replace(/[\s\-./]/g, "");
}

function hit(r: IndexedRecord, matchedOn: string, matchedLabel: string, matchedText: string, score: number): SearchHit {
  return {
    subject_type: r.type,
    subject_id: r.id,
    subject: { id: r.id, type: r.type, label: r.label, type_label: TYPE_LABEL[r.type] },
    matched_on: matchedOn,
    matched_on_label: matchedLabel,
    matched_text: matchedText,
    score,
  };
}

/** Mock search: numbers first (exact, then prefix), then label, then other words. */
export function searchIndex(q: string, types?: readonly SubjectType[] | null, index: IndexedRecord[] = SEARCH_INDEX): SearchHit[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const nq = normaliseRef(query);
  const out: SearchHit[] = [];
  for (const r of index) {
    if (types?.length && !types.includes(r.type)) continue;
    let best: SearchHit | null = null;
    for (const [what, ref] of r.refs) {
      const nr = normaliseRef(ref);
      if (nq.length >= 2 && nr === nq) best = hit(r, "reference", what, ref, 1);
      else if (nq.length >= 3 && nr.includes(nq) && (!best || best.score < 0.9)) best = hit(r, "reference", what, ref, 0.9);
    }
    if (!best && r.label.toLowerCase().includes(query)) best = hit(r, "name", "Name", r.label, r.label.toLowerCase().startsWith(query) ? 0.8 : 0.7);
    if (!best) {
      const words = query.split(/\s+/);
      const hay = `${r.label} ${r.text}`.toLowerCase();
      if (words.every((w) => hay.includes(w))) best = hit(r, "text", "Details", r.text, 0.5);
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Mock lookup: exact numbers only. */
export function lookupIndex(ref: string, index: IndexedRecord[] = SEARCH_INDEX): SearchHit[] {
  const nq = normaliseRef(ref);
  if (nq.length < 3) return [];
  const out: SearchHit[] = [];
  for (const r of index) {
    const m = r.refs.find(([, v]) => normaliseRef(v) === nq) ?? (normaliseRef(r.id) === nq ? (["Reference", r.id] as [string, string]) : undefined);
    if (m) out.push(hit(r, "reference", m[0], m[1], 1));
  }
  return out;
}

defineMockOp("search_records", ({ query }) => {
  const items = searchIndex(query?.q ?? "", query?.types ?? null);
  return mockResponse(mockPage(items, { cursor: query?.cursor, limit: query?.limit ?? 25 }));
});

defineMockOp("lookup_record", ({ query }) => mockResponse({ ref: query?.ref ?? "", matches: lookupIndex(query?.ref ?? "") }));

// ---------- hooks ----------

/** Quick results for the palette and lookup field (first page only). */
export function useQuickSearch(q: string, opts: { types?: SubjectType[]; enabled?: boolean; limit?: number } = {}) {
  const query = q.trim();
  return useOp(
    "search_records",
    { query: { q: query, types: opts.types?.length ? opts.types : undefined, limit: opts.limit ?? 8 } },
    { enabled: (opts.enabled ?? true) && query.length >= 2, staleTime: 30_000, placeholderData: (prev) => prev },
  );
}

/** The search results page: every page, with load more. */
export function useSearchResults(q: string, types?: SubjectType[]) {
  const query = q.trim();
  return useInfiniteOp("search_records", { query: { q: query, types: types?.length ? types : undefined } }, { enabled: query.length >= 2, limit: 25 });
}

/** Exact lookup of a typed number. */
export function useLookup(ref: string, enabled = true) {
  const r = ref.trim();
  return useQuery({
    queryKey: opKey("lookup_record", { query: { ref: r } }),
    queryFn: ({ signal }) => callOp("lookup_record", { query: { ref: r }, signal }),
    enabled: enabled && r.length >= 3,
    staleTime: 60_000,
  });
}

/** Does this text look like a record number (letters + digits, or a container/BL pattern)? */
export function looksLikeRef(s: string): boolean {
  const t = s.trim();
  return /^[A-Za-z]{2,5}[\s-]?\d/.test(t) || /^\d{5,}$/.test(t) || /^[A-Za-z]{4}\s?\d{6}-?\d$/.test(t);
}
