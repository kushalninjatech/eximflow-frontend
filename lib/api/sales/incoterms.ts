/**
 * Incoterms 2020 rules as the backend applies them (app/validators/incoterms.py, ADR 0023).
 * Used by the quotation and sales-order editors to show which charges a term carries and to
 * explain, before the server does, why a quotation can't be sent yet.
 */
import type { Schema } from "@/lib/api/core/typed";

export type IncotermCode = Schema<"app__core__order_constants__IncotermCode">;
export type PlaceKind = "place" | "port_of_shipment" | "port_of_destination" | "place_of_destination";

export interface IncotermRule {
  code: IncotermCode;
  name: string;
  /** FAS, FOB, CFR, CIF: sea and inland waterway only. */
  seaOnly: boolean;
  place: PlaceKind;
  sellerPaysMainCarriage: boolean;
  sellerInsures: boolean;
  /** The any-mode rule to use instead of a sea-only one (FOB → FCA). */
  anyModeEquivalent: IncotermCode | null;
}

const r = (
  code: IncotermCode,
  name: string,
  seaOnly: boolean,
  place: PlaceKind,
  sellerPaysMainCarriage: boolean,
  sellerInsures: boolean,
  anyModeEquivalent: IncotermCode | null = null,
): IncotermRule => ({ code, name, seaOnly, place, sellerPaysMainCarriage, sellerInsures, anyModeEquivalent });

export const INCOTERMS_2020: Readonly<Record<IncotermCode, IncotermRule>> = {
  EXW: r("EXW", "Ex Works", false, "place", false, false),
  FCA: r("FCA", "Free Carrier", false, "place", false, false),
  FAS: r("FAS", "Free Alongside Ship", true, "port_of_shipment", false, false, "FCA"),
  FOB: r("FOB", "Free on Board", true, "port_of_shipment", false, false, "FCA"),
  CFR: r("CFR", "Cost and Freight", true, "port_of_destination", true, false, "CPT"),
  CIF: r("CIF", "Cost, Insurance and Freight", true, "port_of_destination", true, true, "CIP"),
  CPT: r("CPT", "Carriage Paid To", false, "place_of_destination", true, false),
  CIP: r("CIP", "Carriage and Insurance Paid To", false, "place_of_destination", true, true),
  DAP: r("DAP", "Delivered at Place", false, "place_of_destination", true, false),
  DPU: r("DPU", "Delivered at Place Unloaded", false, "place_of_destination", true, false),
  DDP: r("DDP", "Delivered Duty Paid", false, "place_of_destination", true, false),
};

/** Display order of the cost-sheet ladder (QUO-03): EXW → DDP. */
export const LADDER: readonly IncotermCode[] = ["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"];

export const INCOTERM_CODES = LADDER;

/** Terms dropped from earlier editions → the 2020 rule to use instead. */
export const LEGACY_TERMS: Readonly<Record<string, IncotermCode>> = { DAT: "DPU", DDU: "DAP", DAF: "DAP", DES: "DAP", DEQ: "DPU", "C&F": "CFR", CNF: "CFR" };

export type ChargeRule = "required" | "optional" | "forbidden";

/**
 * (freight, insurance) for a term. E/F terms carry neither; CFR/CPT freight only; CIF/CIP both
 * (required); D terms freight, and may show insurance the seller buys for itself. No term (a
 * domestic purchase): both optional.
 */
export function chargeRules(incoterm: IncotermCode | null | undefined): { freight: ChargeRule; insurance: ChargeRule } {
  if (!incoterm) return { freight: "optional", insurance: "optional" };
  const rule = INCOTERMS_2020[incoterm];
  const freight: ChargeRule = rule.sellerPaysMainCarriage ? "required" : "forbidden";
  let insurance: ChargeRule = "forbidden";
  if (rule.sellerInsures) insurance = "required";
  else if (rule.sellerPaysMainCarriage && incoterm.startsWith("D")) insurance = "optional";
  return { freight, insurance };
}

export function isIncoterm(value: string): value is IncotermCode {
  return Object.prototype.hasOwnProperty.call(INCOTERMS_2020, value);
}

export type IncotermIssueCode = "incoterm_required" | "incoterm_legacy" | "incoterm_unknown" | "incoterm_place_required" | "incoterm_sea_only";

export interface IncotermIssue {
  code: IncotermIssueCode;
  message: string;
}

/** What the named place should be, in words, for a term ("port of shipment"). */
export function placeLabel(kind: PlaceKind): string {
  return { place: "named place", port_of_shipment: "port of shipment", port_of_destination: "port of destination", place_of_destination: "place of destination" }[kind];
}

/**
 * Check a term and its named place before a price leaves the company (quotation sent, PI issued).
 * `mode` adds the sea-only check ("FOB is for sea freight; use FCA by air").
 */
export function validateIncoterm(term: string | null | undefined, namedPlace: string | null | undefined, opts: { mode?: string | null; requirePlace?: boolean } = {}): IncotermIssue[] {
  const code = (term ?? "").trim().toUpperCase();
  if (!code) return [{ code: "incoterm_required", message: "Choose an Incoterm." }];
  if (LEGACY_TERMS[code]) return [{ code: "incoterm_legacy", message: `${code} isn't an Incoterms 2020 rule. Use ${LEGACY_TERMS[code]}.` }];
  if (!isIncoterm(code)) return [{ code: "incoterm_unknown", message: `${code} isn't an Incoterms 2020 rule.` }];
  const rule = INCOTERMS_2020[code];
  const issues: IncotermIssue[] = [];
  if ((opts.requirePlace ?? true) && !(namedPlace && namedPlace.trim())) {
    issues.push({ code: "incoterm_place_required", message: `${code} needs a ${placeLabel(rule.place)}.` });
  }
  if (rule.seaOnly && opts.mode && opts.mode !== "sea" && opts.mode !== "inland_waterway") {
    issues.push({ code: "incoterm_sea_only", message: `${code} is for sea freight. Use ${rule.anyModeEquivalent} for ${opts.mode.replace("_", " ")}.` });
  }
  return issues;
}
