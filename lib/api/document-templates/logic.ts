/**
 * Document templates (TPL-01, TPL-02): one active template per document type, variant and language; built-in
 * templates to copy from; letterhead lines; a source check before saving (the server parses the template in
 * a sandbox and refuses what doesn't parse).
 */
import type { Schema } from "@/lib/api/core/typed";
import type { Defaulted } from "@/lib/api/setup/adapter";
import { tSetup } from "@/lib/api/setup/copy";

export type DocumentTemplate = Schema<"DocumentTemplateRead">;
export type DocumentTemplateCreate = Defaulted<Schema<"DocumentTemplateCreate">, "is_active" | "is_default" | "letterhead_lines" | "locale" | "variant">;
export type DocumentTemplateUpdate = Schema<"DocumentTemplateUpdate">;
export type BuiltinTemplate = Schema<"BuiltinTemplateRead">;
export type DocType = Schema<"ComposeDocType">;
export type TemplatePreviewRequest = Defaulted<Schema<"TemplatePreviewRequest">, "letterhead_lines">;

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  QUOTATION: "Quotation",
  PI: "Proforma invoice",
  CI: "Commercial invoice",
  PL: "Packing list",
  SI: "Shipping instructions",
  VGM: "VGM declaration",
  COO: "Certificate of origin application",
  DGD: "Dangerous goods declaration",
  INS: "Insurance declaration",
  LC_COVER: "LC presentation cover letter",
  DRAFT: "Bill of exchange (draft)",
  SUPPLIER_PO: "Purchase order to supplier",
};

/** TPL-01 order: sales documents first, then shipping, then bank. */
export const DOC_TYPE_ORDER: readonly DocType[] = ["QUOTATION", "PI", "CI", "PL", "SUPPLIER_PO", "SI", "VGM", "DGD", "COO", "INS", "LC_COVER", "DRAFT"];

export const VARIANT_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export const LOCALE_RE = /^[a-z]{2}(-[A-Z]{2})?$/;

/** "Buyer: Hanseatic GmbH" → "buyer-hanseatic-gmbh" (a valid variant key). */
export function variantFromName(name: string): string {
  const v = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return VARIANT_RE.test(v) ? v : "custom";
}

/** Cheap structural check of a Jinja source: balanced `{{ }}`, `{% %}`, and block tags closed. */
export function sourceProblem(source: string): string | null {
  if (!source.trim()) return tSetup("logic.templates.empty");
  if (source.length > 200_000) return tSetup("logic.templates.too_long");
  const opens = (source.match(/\{\{/g) ?? []).length;
  const closes = (source.match(/\}\}/g) ?? []).length;
  if (opens !== closes) return tSetup("logic.templates.placeholder_open");
  const tagOpen = (source.match(/\{%/g) ?? []).length;
  const tagClose = (source.match(/%\}/g) ?? []).length;
  if (tagOpen !== tagClose) return tSetup("logic.templates.tag_open");
  const stack: string[] = [];
  for (const m of source.matchAll(/\{%-?\s*(\w+)/g)) {
    const tag = m[1];
    if (["if", "for", "block", "macro"].includes(tag)) stack.push(tag);
    else if (tag.startsWith("end")) {
      const want = tag.slice(3);
      if (stack.pop() !== want) return tSetup("logic.templates.tag_mismatch", { tag, want });
    }
  }
  if (stack.length) return tSetup("logic.templates.tag_unclosed", { tag: stack[stack.length - 1] });
  return null;
}

export interface TemplateRow {
  type: DocType;
  label: string;
  /** The template documents of this type use now (the default active one), or the built-in. */
  active: DocumentTemplate | null;
  builtin: BuiltinTemplate | null;
  variants: DocumentTemplate[];
}

/** TPL-01: one row per document type with the template in use and the other variants. */
export function templateRows(templates: readonly DocumentTemplate[], builtins: readonly BuiltinTemplate[], locale = "en"): TemplateRow[] {
  return DOC_TYPE_ORDER.map((type) => {
    const mine = templates.filter((t) => t.document_type_code === type && !t.archived_at);
    const active = mine.find((t) => t.is_default && t.is_active && t.locale === locale) ?? mine.find((t) => t.is_default && t.is_active) ?? null;
    return { type, label: DOC_TYPE_LABELS[type], active, builtin: builtins.find((b) => b.document_type_code === type && b.locale === locale) ?? builtins.find((b) => b.document_type_code === type) ?? null, variants: mine.filter((t) => t !== active) };
  });
}

/** Letterhead lines from a textarea: trimmed, empties dropped, at most 300 characters each. */
export function parseLetterhead(text: string): { lines: string[]; error: string | null } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const long = lines.findIndex((l) => l.length > 300);
  return { lines, error: long >= 0 ? tSetup("logic.templates.letterhead_long", { line: long + 1 }) : null };
}

/** A new template copied from a built-in (TPL-02 "Copy and edit"). */
export function copyOfBuiltin(b: BuiltinTemplate, name?: string): DocumentTemplateCreate {
  return { document_type_code: b.document_type_code, name: name ?? `${b.name} (copy)`, source: b.source, locale: b.locale, variant: "custom", is_default: false, is_active: true };
}
