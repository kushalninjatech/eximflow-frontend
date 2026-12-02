import { DAY, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import { DOC_TYPE_LABELS, DOC_TYPE_ORDER, type BuiltinTemplate, type DocumentTemplate } from "./logic";

const SRC = (title: string) => `<header>{% for line in letterhead %}<p>{{ line }}</p>{% endfor %}</header>\n<h1>${title}</h1>\n<p>No. {{ document.number }} · {{ document.date }}</p>\n<p>Buyer: {{ buyer.name }}, {{ buyer.country }}</p>\n<table>{% for l in lines %}<tr><td>{{ l.description }}</td><td>{{ l.quantity }}</td><td>{{ l.amount }}</td></tr>{% endfor %}</table>\n<p>Total {{ totals.amount }} {{ totals.currency }}</p>`;

export function builtinFixtures(): BuiltinTemplate[] {
  return DOC_TYPE_ORDER.flatMap((t) => [
    { document_type_code: t, locale: "en", name: `${DOC_TYPE_LABELS[t]} — EximFlow standard`, ref: `builtin:${t.toLowerCase()}:standard:en`, source: SRC(DOC_TYPE_LABELS[t].toUpperCase()), variant: "standard" },
    ...(t === "PI" || t === "CI" ? [{ document_type_code: t, locale: "es", name: `${DOC_TYPE_LABELS[t]} — estándar (español)`, ref: `builtin:${t.toLowerCase()}:standard:es`, source: SRC(t === "PI" ? "FACTURA PROFORMA" : "FACTURA COMERCIAL"), variant: "standard" }] : []),
  ]);
}

const LETTERHEAD = ["Meridian Exports Private Limited", "Unit 402, Trade Centre, Bandra Kurla Complex, Mumbai 400051, India", "IEC AAACM1234C · GSTIN 27AAACM1234C1Z4"];

const tpl = (n: number, t: Partial<DocumentTemplate> & Pick<DocumentTemplate, "document_type_code" | "name">): DocumentTemplate => ({
  id: fixtureId(45, n),
  description: null,
  is_active: true,
  is_default: true,
  letterhead_lines: LETTERHEAD,
  locale: "en",
  logo_document_id: null,
  source: SRC(DOC_TYPE_LABELS[t.document_type_code].toUpperCase()),
  variant: "standard",
  archived_at: null,
  created_at: fromNow(-200 * DAY),
  updated_at: fromNow(-15 * DAY),
  version: 2,
  ...t,
});

export function templateFixtures(): DocumentTemplate[] {
  return [
    tpl(1, { document_type_code: "PI", name: "Meridian proforma" }),
    tpl(2, { document_type_code: "PI", name: "Proforma for LatAm buyers (Spanish)", locale: "es", variant: "latam", description: "Spanish wording for buyers in Brazil, Mexico and Chile." }),
    tpl(3, { document_type_code: "CI", name: "Meridian commercial invoice" }),
    tpl(4, { document_type_code: "PL", name: "Packing list with drum marks", description: "Adds drum and pallet marks per line." }),
    tpl(5, { document_type_code: "CI", name: "Invoice for Hanseatic Chemie (buyer variant)", variant: "hanseatic-chemie", is_default: false, description: "Buyer asked for their PO number and EORI on the invoice." }),
    tpl(6, { document_type_code: "QUOTATION", name: "Old quotation layout", is_default: false, is_active: false, archived_at: fromNow(-40 * DAY) }),
  ];
}
