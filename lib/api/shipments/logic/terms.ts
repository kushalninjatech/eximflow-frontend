/** Defaults that follow from the Incoterm (ADR 0090), shown in SHP-02 and SHP-04 and editable. */
import type { Shipment } from "../types";

const SELLER_PAYS_FREIGHT = new Set(["CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"]);
const SELLER_INSURES = new Set(["CIF", "CIP", "DAP", "DPU", "DDP"]);

/**
 * Freight terms that follow from the Incoterm (ADR 0090): the seller pays the main carriage under C and D terms
 * (freight prepaid at origin), the buyer under E and F terms (freight collect). The same for exports and imports:
 * the terms are about the sale, not about which side we are.
 */
export function defaultFreightTerms(incoterm: Shipment["incoterm"]): Shipment["freight_terms"] {
  return SELLER_PAYS_FREIGHT.has(incoterm) ? "prepaid" : "collect";
}

/** Who insures the cargo under the Incoterm: the seller under CIF, CIP and D terms, otherwise the buyer. */
export function defaultInsurance(incoterm: Shipment["incoterm"]): Shipment["insurance_responsibility"] {
  return SELLER_INSURES.has(incoterm) ? "seller" : "buyer";
}


/**
 * Inland transport paperwork by the country the truck runs in (SHP-18). The consignment note has a local name
 * (LR in India, CMR across Europe) and some countries require a transport permit before dispatch (India's e-way
 * bill). Labels live in the catalogue (`trip.noteLabel.<key>`, `trip.permitLabel.<key>`); this says which apply.
 */
const EU_CMR = new Set(["AT", "BE", "BG", "CH", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GB", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK", "TR"]);
const PERMIT_COUNTRIES: Record<string, string> = { IN: "IN" };

export function inlandPaperwork(country: string | null | undefined): { noteKey: string; permitKey: string | null; permitRequired: boolean } {
  const c = (country ?? "").toUpperCase();
  const noteKey = c === "IN" ? "IN" : EU_CMR.has(c) ? "CMR" : "default";
  const permitKey = PERMIT_COUNTRIES[c] ?? null;
  return { noteKey, permitKey, permitRequired: !!permitKey };
}
