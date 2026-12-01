/**
 * Mock "AI column mapping": scores each header against synonym lists per target field.
 * Mirrors what `POST /imports` returns so the UI can be built before the backend exists.
 */
import type { ColumnMapping, ImportKind, TargetField } from "./types";

interface TargetSpec extends TargetField {
  /** [normalised synonym, confidence when the header contains it as whole words] */
  synonyms: [string, number][];
}

const PARTY_TARGETS: TargetSpec[] = [
  { key: "legal_name", label: "Legal name", phrase: "the legal name", required: true, synonyms: [["company name", 0.99], ["legal name", 0.99], ["party name", 0.97], ["customer name", 0.95], ["name", 0.9]] },
  { key: "country", label: "Country", phrase: "the country", synonyms: [["country", 0.99]] },
  { key: "primary_contact", label: "Primary contact", phrase: "the primary contact", synonyms: [["contact person", 0.96], ["contact name", 0.96], ["contact", 0.9]] },
  { key: "contact_email", label: "Contact email", phrase: "the contact email", synonyms: [["e mail", 0.99], ["email", 0.99], ["mail id", 0.95]] },
  { key: "whatsapp", label: "WhatsApp number", phrase: "a WhatsApp number", synonyms: [["whatsapp", 0.93], ["mobile", 0.9], ["phone", 0.88]] },
  { key: "party_role", label: "Party role", phrase: "the party role", synonyms: [["type", 0.95], ["party type", 0.97], ["role", 0.93]] },
  { key: "default_port", label: "Default port (UN/LOCODE)", phrase: "the default port", synonyms: [["port", 0.91], ["locode", 0.97]] },
  { key: "notify_party", label: "Notify party", phrase: "the notify party", synonyms: [["notify party", 0.98], ["notify", 0.9]] },
  { key: "alert_contact", label: "Contact for alerts", phrase: "a contact for alerts", synonyms: [["alert contact", 0.97], ["alerts", 0.92], ["notify", 0.9]] },
  { key: "address", label: "Address", phrase: "the address", synonyms: [["address", 0.97]] },
  { key: "tax_id", label: "Tax id", phrase: "a tax id", synonyms: [["tax id", 0.97], ["gst", 0.92], ["vat", 0.92], ["trn", 0.92], ["ein", 0.92]] },
  { key: "currency", label: "Currency", phrase: "the currency", synonyms: [["currency", 0.99], ["ccy", 0.95]] },
  { key: "payment_terms", label: "Payment terms", phrase: "payment terms", synonyms: [["payment terms", 0.98], ["terms", 0.9]] },
];

const PRODUCT_TARGETS: TargetSpec[] = [
  { key: "description", label: "Product description", phrase: "the product description", required: true, synonyms: [["item description", 0.98], ["description", 0.97], ["product", 0.93], ["item", 0.9]] },
  { key: "hs_code", label: "HS code", phrase: "the HS code", synonyms: [["hs code", 0.99], ["hsn", 0.97], ["hs", 0.95], ["tariff", 0.9]] },
  { key: "unit", label: "Unit", phrase: "the unit", synonyms: [["uom", 0.97], ["unit", 0.95]] },
  { key: "unit_price", label: "Unit price", phrase: "the unit price", synonyms: [["unit price", 0.98], ["rate", 0.94], ["price", 0.93]] },
  { key: "net_weight", label: "Net weight (kg)", phrase: "the net weight", synonyms: [["net wt", 0.96], ["net weight", 0.98], ["weight", 0.9]] },
  { key: "gross_weight", label: "Gross weight (kg)", phrase: "the gross weight", synonyms: [["gross wt", 0.96], ["gross weight", 0.98], ["weight", 0.9]] },
  { key: "packaging", label: "Packaging", phrase: "the packaging", synonyms: [["packing", 0.95], ["packaging", 0.97]] },
  { key: "origin", label: "Country of origin", phrase: "the country of origin", synonyms: [["origin", 0.96], ["country of origin", 0.99]] },
  { key: "un_number", label: "UN number", phrase: "the UN number", synonyms: [["un no", 0.97], ["un number", 0.99]] },
  { key: "dg_class", label: "DG class", phrase: "the DG class", synonyms: [["dg class", 0.98], ["imdg", 0.95], ["class", 0.9]] },
];

const TARGETS: Record<ImportKind, TargetSpec[]> = { parties: PARTY_TARGETS, products: PRODUCT_TARGETS };

/** Canned headers used in mock mode for xlsx and other non-CSV files. */
export const CANNED_HEADERS: Record<ImportKind, { headers: string[]; sample: string[]; rows: number; duplicates: number }> = {
  parties: {
    headers: ["Company Name", "Country", "Contact Person", "E-mail", "Mob / WhatsApp", "Type (Buyer/Supp)", "Port", "Notify", "Address", "GST / VAT No", "Currency", "Payment Terms"],
    sample: ["Rhein Chemie Handel GmbH", "DE", "Jonas Weber", "jonas@rheinchemie.example", "+49 40 5550 1234", "Buyer", "DEHAM", "Same as buyer", "Hamburg 20457", "DE123456789", "EUR", "CAD 30 days"],
    rows: 146,
    duplicates: 3,
  },
  products: {
    headers: ["Item Description", "HSN Code", "UOM", "Rate (USD)", "Weight (kg)", "Packing", "Origin", "UN No"],
    sample: ["Ethyl acetate 99.9%", "29153100", "KG", "1.42", "16000", "200 L drums", "IN", "UN1173"],
    rows: 58,
    duplicates: 1,
  },
};

export function targetsFor(kind: ImportKind): TargetField[] {
  return TARGETS[kind].map(({ key, label, phrase, required }) => ({ key, label, phrase, required }));
}

export function normaliseHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function containsWords(hay: string, needle: string): boolean {
  return ` ${hay} `.includes(` ${needle} `);
}

/** Propose a mapping for each header. Ties between targets become "needs your choice". */
export function proposeMapping(headers: string[], kind: ImportKind, sample: (string | null)[] = []): ColumnMapping[] {
  const specs = TARGETS[kind];
  return headers.map((column, i) => {
    const h = normaliseHeader(column);
    const scored = specs
      .map((t) => ({ key: t.key, score: Math.max(0, ...t.synonyms.filter(([s]) => containsWords(h, s)).map(([, w]) => w)) }))
      .filter((s) => s.score >= 0.85)
      .sort((a, b) => b.score - a.score);
    const base = { column, sample: sample[i] ?? null };
    if (scored.length === 0) return { ...base, target: null, confidence: 0, status: "unmapped" as const, options: [] };
    const top = scored[0];
    const rivals = scored.filter((s) => top.score - s.score <= 0.02);
    if (rivals.length > 1) return { ...base, target: null, confidence: 0, status: "needs_choice" as const, options: rivals.map((r) => r.key) };
    return { ...base, target: top.key, confidence: top.score, status: "mapped" as const, options: [] };
  });
}

/** Parse one CSV line, honouring double-quoted cells. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === ";" || ch === "\t") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseCsv(text: string): { headers: string[]; sample: string[]; rows: string[][] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const headers = lines.length ? parseCsvLine(lines[0]).filter((h, i, a) => h !== "" || i < a.length - 1) : [];
  const rows = lines.slice(1).map(parseCsvLine);
  return { headers, sample: rows[0] ?? [], rows };
}

/** Count rows whose first column repeats an earlier row or an existing record. */
export function countDuplicates(rows: string[][], existing: string[] = []): number {
  const seen = new Set(existing.map((e) => e.trim().toLowerCase()));
  let dup = 0;
  for (const r of rows) {
    const k = (r[0] ?? "").trim().toLowerCase();
    if (!k) continue;
    if (seen.has(k)) dup++;
    else seen.add(k);
  }
  return dup;
}

/** Problems that block "Confirm mapping". Empty array = good to go. */
export function validateMapping(columns: ColumnMapping[], choices: Record<string, string | null>, targets: TargetField[]): string[] {
  const errors: string[] = [];
  const label = (k: string) => targets.find((t) => t.key === k)?.label ?? k;
  for (const c of columns) {
    if (c.status === "needs_choice" && !(c.column in choices)) errors.push(`Pick what “${c.column}” maps to.`);
  }
  const used = new Map<string, string[]>();
  for (const c of columns) {
    const t = c.column in choices ? choices[c.column] : c.target;
    if (t) used.set(t, [...(used.get(t) ?? []), c.column]);
  }
  for (const [t, cols] of used) {
    if (cols.length > 1) errors.push(`${cols.map((c) => `“${c}”`).join(" and ")} both map to ${label(t)}. Keep one.`);
  }
  for (const t of targets) {
    if (t.required && !used.has(t.key)) errors.push(`Map a column to ${t.label}; every row needs one.`);
  }
  return errors;
}

/** The AI summary line above the mapping table. */
export function mappingSummary(columns: ColumnMapping[], targets: TargetField[], duplicates: number, kind: ImportKind): { headline: string; detail: string } {
  const mapped = columns.filter((c) => c.status === "mapped").length;
  const phrase = (k: string) => targets.find((t) => t.key === k)?.phrase ?? k;
  const notes: string[] = [];
  for (const c of columns.filter((x) => x.status === "needs_choice")) {
    const opts = c.options.map(phrase);
    notes.push(`“${c.column}” could be ${opts.slice(0, -1).join(", ")} or ${opts[opts.length - 1]}, so please pick one.`);
  }
  const unmapped = columns.filter((c) => c.status === "unmapped");
  if (unmapped.length) notes.push(`${unmapped.map((c) => `“${c.column}”`).join(", ")} ${unmapped.length === 1 ? "has" : "have"} no match and won’t be imported unless you pick a field.`);
  if (duplicates > 0) notes.push(`${duplicates} ${duplicates === 1 ? "row looks like a duplicate" : "rows look like duplicates"} of existing ${kind}.`);
  return { headline: `Mapped ${mapped} of ${columns.length} columns.`, detail: notes.join(" ") };
}
