/**
 * What each country pack prints on documents: which registrations head the letterhead and which declarations a
 * document carries. Data, not code — a new country is a new entry. The wording lives in the `print` catalogue under
 * `decl.<code>` in every document language; parameters come from the issuer's registrations and the shipment.
 *
 * In http mode the backend resolves declarations from the pack (`GET /country-packs`) and sends them with the
 * document data; the mock adapter uses this table to build the same list.
 */
// F0-STANDIN: replace pack metadata with lib/packs.ts (F0 core) once it exposes print rules from GET /country-packs.
import type { Declaration, PrintKind, TaxId } from "./types";

type Condition = "always" | "lut" | "igst" | "zero-rated" | "us-controlled" | "preferential";

export interface PackDeclarationRule {
  code: string;
  kinds: PrintKind[];
  when: Condition;
  /** Parameter names filled from the context. */
  params?: string[];
}

export interface PackPrintRules {
  pack: string;
  /** Registration schemes shown on the letterhead, in order. */
  letterhead: string[];
  declarations: PackDeclarationRule[];
}

const INVOICES: PrintKind[] = ["commercial-invoice", "customs-invoice"];
const SALES: PrintKind[] = ["proforma-invoice", "commercial-invoice", "customs-invoice"];

export const PACK_RULES: Record<string, PackPrintRules> = {
  IN: {
    pack: "IN",
    letterhead: ["GSTIN", "IEC", "PAN"],
    declarations: [
      { code: "in.lut", kinds: INVOICES, when: "lut", params: ["arn", "lutDate"] },
      { code: "in.igst", kinds: INVOICES, when: "igst" },
      { code: "in.rodtep", kinds: ["commercial-invoice"], when: "always" },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  EU: {
    pack: "EU",
    letterhead: ["VAT", "EORI"],
    declarations: [
      { code: "eu.vat-export", kinds: INVOICES, when: "zero-rated" },
      { code: "eu.origin-rex", kinds: ["commercial-invoice"], when: "preferential", params: ["rex", "origin"] },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  US: {
    pack: "US",
    letterhead: ["EIN"],
    declarations: [
      { code: "us.ear", kinds: [...SALES, "shipping-instructions"], when: "us-controlled" },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  AE: {
    pack: "AE",
    letterhead: ["TRN", "Trade licence"],
    declarations: [
      { code: "ae.zero-rated", kinds: INVOICES, when: "zero-rated", params: ["trn"] },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  VN: {
    pack: "VN",
    letterhead: ["MST"],
    declarations: [
      { code: "vn.vat-zero", kinds: INVOICES, when: "zero-rated", params: ["mst"] },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  BR: {
    pack: "BR",
    letterhead: ["CNPJ", "IE"],
    declarations: [
      { code: "br.export-exempt", kinds: INVOICES, when: "zero-rated" },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
  KE: {
    pack: "KE",
    letterhead: ["KRA PIN"],
    declarations: [
      { code: "ke.zero-rated", kinds: INVOICES, when: "zero-rated", params: ["pin"] },
      { code: "gen.true-correct", kinds: INVOICES, when: "always" },
    ],
  },
};

export interface DeclarationContext {
  /** India: export under LUT (no IGST) or with IGST paid. */
  igstPaid?: boolean;
  zeroRated?: boolean;
  usControlled?: boolean;
  preferential?: boolean;
  params?: Record<string, string>;
}

function applies(when: Condition, ctx: DeclarationContext): boolean {
  switch (when) {
    case "always":
      return true;
    case "lut":
      return ctx.igstPaid === false;
    case "igst":
      return ctx.igstPaid === true;
    case "zero-rated":
      return ctx.zeroRated !== false;
    case "us-controlled":
      return ctx.usControlled === true;
    case "preferential":
      return ctx.preferential === true;
  }
}

/** The declarations a document of `kind` from a company under `pack` carries. Unknown packs print none. */
export function declarationsFor(pack: string, kind: PrintKind, ctx: DeclarationContext = {}): Declaration[] {
  const rules = PACK_RULES[pack];
  if (!rules) return [];
  return rules.declarations
    .filter((r) => r.kinds.includes(kind) && applies(r.when, ctx))
    .map((r) => ({ code: r.code, params: r.params ? Object.fromEntries(r.params.map((p) => [p, ctx.params?.[p] ?? ""])) : undefined }));
}

/** Registrations to print on the letterhead, in the pack's order; others follow. */
export function letterheadIds(pack: string, ids: TaxId[] = []): TaxId[] {
  const order = PACK_RULES[pack]?.letterhead ?? [];
  const rank = (s: string) => {
    const i = order.indexOf(s);
    return i === -1 ? order.length : i;
  };
  return [...ids].sort((a, b) => rank(a.scheme) - rank(b.scheme));
}
