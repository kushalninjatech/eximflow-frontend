// Synthetic demo data only (CLAUDE.md rule 5). Dates are relative to now.
import { DAY, fromNow } from "@/lib/api/core/mock";
import type { IfMissing, PackCountry, RuleInput, RulePackKind, RuleSuggestion, SampleShipment } from "./types";

type RawRule = [condition: string, document: string, issuer: string, lead: number, anchor: string, ifMissing: IfMissing];

export interface PackSeed {
  id: string;
  name: string;
  kind: RulePackKind;
  kind_label: string;
  version: string;
  updated_days_ago: number;
  country: PackCountry;
  description: string;
  scope: string[];
  shipments_using: number;
  rules: RawRule[];
}

export const COUNTRIES: PackCountry[] = [
  { code: "_global", name: "Global default" },
  { code: "IN", name: "India" },
  { code: "EU", name: "EU" },
  { code: "AE", name: "UAE + GCC" },
  { code: "KR", name: "Korea" },
  { code: "US", name: "USA" },
  { code: "GB", name: "UK" },
];

export const country = (code: string): PackCountry => COUNTRIES.find((c) => c.code === code) ?? { code, name: code };

export const PACK_SEEDS: PackSeed[] = [
  {
    id: "rp-dg-eu", name: "DG chemicals → EU", kind: "built_in_edited", kind_label: "Built-in · edited", version: "v3.2", updated_days_ago: 19, country: country("EU"),
    description: "Flammable and corrosive liquids to Hamburg, Rotterdam, Antwerp",
    scope: ["HS 29xx, 38xx", "UN class 3, 8", "Destination EU + UK", "Sea, FCL / ISO tank"], shipments_using: 14,
    rules: [
      ["always", "Commercial invoice with UN no. per line", "You", 0, "BL draft", "blocks"],
      ["always", "Packing list, drum-wise", "You", 0, "BL draft", "blocks"],
      ["UN class = 3", "DG declaration (IMDG)", "Forwarder", 3, "Vessel DG cut-off", "blocks"],
      ["UN class in (3, 8)", "MSDS, 16 sections, EU format", "Supplier", 5, "Booking request", "blocks"],
      ["packing group in (II, III)", "UN packaging certificate", "Supplier", 5, "Stuffing date", "blocks"],
      ["destination in EU", "REACH only-representative letter", "Buyer’s OR", 10, "Shipment date", "warns"],
      ["container = ISO tank", "Tank cleaning certificate", "Surveyor", 2, "Stuffing date", "blocks"],
      ["payment = LC", "Certificate of origin", "Chamber of commerce", 2, "BL date + 21 d", "warns"],
    ],
  },
  {
    id: "rp-spices-gcc", name: "Spices → GCC", kind: "built_in", kind_label: "Built-in", version: "v2.0", updated_days_ago: 59, country: country("AE"),
    description: "Cumin, turmeric, chilli, coriander to Jebel Ali and Jeddah",
    scope: ["HS 0904–0910", "Destination AE, SA, OM, QA", "Sea, FCL"], shipments_using: 9,
    rules: [
      ["always", "Phytosanitary certificate", "Plant quarantine", 3, "Shipment date", "blocks"],
      ["always", "Certificate of origin", "EIC / chamber", 2, "BL date", "blocks"],
      ["always", "Health certificate", "Spices Board", 5, "Shipment date", "blocks"],
      ["always", "Pesticide residue report", "NABL lab", 7, "Shipment date", "blocks"],
      ["destination = SA", "Embassy legalisation", "Saudi embassy", 4, "Docs dispatch", "warns"],
    ],
  },
  {
    id: "rp-pharma-eu", name: "Pharma API → EU", kind: "built_in", kind_label: "Built-in", version: "v1.4", updated_days_ago: 41, country: country("EU"),
    description: "Active ingredients to EU buyers, with batch traceability",
    scope: ["HS 2924, 2933, 2941", "Destination EU", "GMP site required"], shipments_using: 6,
    rules: [
      ["always", "Written Confirmation", "CDSCO", 30, "Shipment date", "blocks"],
      ["always", "GMP certificate of the site", "Manufacturer", 0, "Quotation", "blocks"],
      ["always", "CoA per batch, QA signed", "Manufacturer QA", 1, "Shipment date", "blocks"],
      ["buyer asks DMF", "DMF letter of access", "You", 0, "PO date", "warns"],
      ["temperature-controlled", "Data logger report", "Forwarder", 0, "Arrival", "warns"],
    ],
  },
  {
    id: "rp-textiles-kr", name: "Textiles → Korea CEPA", kind: "custom", kind_label: "Custom", version: "v1.1", updated_days_ago: 90, country: country("KR"),
    description: "Cotton yarn to Busan with preferential duty",
    scope: ["HS 5205, 5206", "Destination KR", "CEPA preference"], shipments_using: 7,
    rules: [
      ["always", "CEPA certificate of origin", "EIC", 2, "BL date", "blocks"],
      ["always", "Packing list, lot-wise cone count", "You", 0, "BL draft", "blocks"],
      ["buyer = Busan Textile", "Customs broker as notify party", "You", 0, "BL draft", "warns"],
      ["dyed yarn", "Azo-free test report", "Accredited lab", 5, "Shipment date", "warns"],
    ],
  },
  {
    id: "rp-eng-us", name: "Engineering → USA", kind: "built_in", kind_label: "Built-in", version: "v2.3", updated_days_ago: 13, country: country("US"),
    description: "Forged and machined parts to Savannah and other US ports",
    scope: ["HS 7307, 8481, 8708", "Destination US", "Sea, FCL / LCL"], shipments_using: 5,
    rules: [
      ["always", "Commercial invoice with HTS 10-digit", "You", 0, "BL draft", "blocks"],
      ["always", "ISF 10+2 data to buyer’s broker", "You", 3, "Vessel loading", "blocks"],
      ["steel product", "Mill test certificate EN 10204 3.1", "Supplier", 2, "Stuffing date", "blocks"],
      ["wooden packing", "ISPM-15 treatment certificate", "Fumigator", 2, "Stuffing date", "blocks"],
    ],
  },
  {
    id: "rp-in-origin", name: "India export (origin side)", kind: "country", kind_label: "Country pack · IN", version: "v1.6", updated_days_ago: 26, country: country("IN"),
    description: "What Indian customs and banks need on every export, whatever the destination",
    scope: ["Origin IN", "Any product", "Sea and air"], shipments_using: 38,
    rules: [
      ["always", "Shipping bill", "CHA", 1, "Gate-in", "blocks"],
      ["always", "Export invoice with IEC and GSTIN", "You", 0, "Shipping bill", "blocks"],
      ["always", "RoDTEP declaration on the shipping bill", "CHA", 1, "Gate-in", "warns"],
      ["payment in (DA, DP, CAD)", "Bank submission set for collection", "You", 0, "BL date + 7 d", "blocks"],
      ["payment = Advance", "FIRA against the advance", "Bank", 0, "Shipping bill", "warns"],
    ],
  },
  {
    id: "rp-global", name: "Global default", kind: "global_default", kind_label: "Default · every lane", version: "v4.0", updated_days_ago: 33, country: country("_global"),
    description: "The baseline for any lane until a more specific pack applies",
    scope: ["Any product", "Any destination", "Sea, air, road"], shipments_using: 38,
    rules: [
      ["always", "Commercial invoice", "You", 0, "BL draft", "blocks"],
      ["always", "Packing list", "You", 0, "BL draft", "blocks"],
      ["always", "Bill of lading or air waybill", "Carrier", 0, "Shipment date", "blocks"],
      ["incoterm in (CIF, CIP)", "Insurance certificate", "Insurer", 1, "Shipment date", "blocks"],
      ["payment = LC", "Certificate of origin, non-preferential", "Chamber of commerce", 2, "BL date", "warns"],
      ["payment = LC", "Bill of exchange", "You", 0, "Docs to bank", "blocks"],
    ],
  },
];

export const LIBRARY_SEEDS: (Omit<PackSeed, "kind" | "kind_label" | "version" | "updated_days_ago" | "shipments_using">)[] = [
  {
    id: "lib-seafood-eu", name: "Frozen seafood → EU", country: country("EU"),
    description: "Shrimp and fish to EU ports with health and catch certificates",
    scope: ["HS 0303, 0306", "Destination EU", "Reefer"],
    rules: [
      ["always", "EU health certificate", "EIC", 3, "Shipment date", "blocks"],
      ["always", "Catch certificate", "MPEDA", 3, "Shipment date", "blocks"],
      ["always", "Reefer temperature log", "Carrier", 0, "Arrival", "warns"],
    ],
  },
  {
    id: "lib-rice-gcc", name: "Basmati rice → GCC", country: country("AE"),
    description: "Rice to Jebel Ali, Dammam and Sohar",
    scope: ["HS 1006", "Destination AE, SA, OM", "Sea, FCL"],
    rules: [
      ["always", "Phytosanitary certificate", "Plant quarantine", 3, "Shipment date", "blocks"],
      ["always", "Certificate of origin", "EIC / chamber", 2, "BL date", "blocks"],
      ["destination = SA", "SFDA product registration", "Buyer", 10, "Shipment date", "warns"],
    ],
  },
  {
    id: "lib-garments-uk", name: "Garments → UK", country: country("GB"),
    description: "Knitted and woven apparel to UK retailers",
    scope: ["HS 61, 62", "Destination GB", "Sea and air"],
    rules: [
      ["always", "Commercial invoice with UK commodity code", "You", 0, "BL draft", "blocks"],
      ["always", "Statement on origin (UK GSP)", "You", 0, "BL date", "warns"],
      ["always", "Packing list by size and colour", "You", 0, "BL draft", "blocks"],
    ],
  },
];

export function toRuleInputs(rules: RawRule[]): RuleInput[] {
  return rules.map(([condition, document, issuer, lead_days, anchor, if_missing]) => ({ condition, document, issuer, lead_days, anchor, if_missing }));
}

export function suggestionsFixture(): RuleSuggestion[] {
  return [
    {
      id: "sug-dg-hamburg",
      pack_id: "rp-dg-eu",
      status: "pending",
      source_label: "from tracking and follow-up history",
      reason: "On EXP-0352 and EXP-0384 the forwarder asked for this notice less than a day before arrival. Adding it now would have flagged both a week earlier.",
      confidence: 0.88,
      evidence: [
        { shipment_ref: "EXP-0352", source_label: "Forwarder email · EXP-0352", quote: "Please share the Hamburg DG port notification today, vessel berths tomorrow morning." },
        { shipment_ref: "EXP-0384", source_label: "Forwarder email · EXP-0384", quote: "Port of Hamburg needs the DG notification before arrival. Can you send it in the next few hours?" },
      ],
      rule: { condition: "port = DEHAM and UN class = 3", document: "Hamburg DG port notification", issuer: "Forwarder", lead_days: 2, anchor: "ETA Hamburg", if_missing: "blocks" },
      created_at: fromNow(-2 * DAY),
    },
    {
      id: "sug-spices-sortex",
      pack_id: "rp-spices-gcc",
      status: "pending",
      source_label: "from buyer messages",
      reason: "Al Noor asked for a sortex report on 3 of the last 4 cumin orders.",
      confidence: 0.81,
      evidence: [
        { shipment_ref: "EXP-0402", source_label: "WhatsApp · Al Noor Foodstuff", quote: "Please send sortex cleaning report with the docs, same as last time." },
        { source_label: "Email · Al Noor Foodstuff, 14 Oct", quote: "Our QC needs the sortex report for every cumin lot." },
      ],
      rule: { condition: "product = cumin and destination = AE", document: "Sortex cleaning report", issuer: "Supplier", lead_days: 3, anchor: "Stuffing date", if_missing: "blocks" },
      created_at: fromNow(-4 * DAY),
    },
  ];
}

export const SAMPLE_SHIPMENTS: SampleShipment[] = [
  {
    ref: "EXP-0418", label: "EXP-0418 · Ethyl acetate, 80 drums → Hamburg",
    attributes: { "UN class": ["3"], "packing group": ["II"], destination: ["DE", "EU"], port: ["DEHAM"], container: ["FCL"], payment: ["DA 60"], incoterm: ["CIF"], product: ["ethyl acetate"], buyer: ["Rhein Chemie Handels GmbH"], HS: ["2915"] },
    flags: [],
  },
  {
    ref: "EXP-0391", label: "EXP-0391 · PVC resin, 4 × 40′ → Antwerp",
    attributes: { destination: ["BE", "EU"], port: ["BEANR"], container: ["FCL"], payment: ["LC 60"], incoterm: ["CFR"], product: ["PVC resin"], buyer: ["Antwerp Polymers NV"], HS: ["3904"] },
    flags: [],
  },
  {
    ref: "EXP-0415", label: "EXP-0415 · Paracetamol API, 12 MT → Rotterdam",
    attributes: { destination: ["NL", "EU"], port: ["NLRTM"], container: ["FCL"], payment: ["DA 60"], incoterm: ["FOB"], product: ["paracetamol API"], buyer: ["Hanseatic Pharma Trading"], HS: ["2924"] },
    flags: ["buyer asks DMF"],
  },
  {
    ref: "EXP-0402", label: "EXP-0402 · Whole cumin, 18 MT → Jebel Ali",
    attributes: { destination: ["AE", "GCC"], port: ["AEJEA"], container: ["FCL"], payment: ["CAD"], incoterm: ["CFR"], product: ["cumin"], buyer: ["Al Noor Foodstuff LLC"], HS: ["0909"] },
    flags: [],
  },
  {
    ref: "EXP-0409", label: "EXP-0409 · Combed cotton yarn → Busan",
    attributes: { destination: ["KR"], port: ["KRPUS"], container: ["FCL"], payment: ["DA 30"], incoterm: ["CIF"], product: ["cotton yarn"], buyer: ["Busan Textile Co."], HS: ["5205"] },
    flags: [],
  },
  {
    ref: "EXP-0421", label: "EXP-0421 · Forged crankshafts → Savannah",
    attributes: { destination: ["US"], port: ["USSAV"], container: ["FCL"], payment: ["DA 30"], incoterm: ["FOB"], product: ["crankshafts"], buyer: ["Savannah Auto Parts Inc."], HS: ["8483"] },
    flags: ["steel product", "wooden packing"],
  },
];

/** The sample the preview opens with for a pack. */
export const DEFAULT_SAMPLE: Record<string, string> = {
  "rp-dg-eu": "EXP-0418",
  "rp-spices-gcc": "EXP-0402",
  "rp-pharma-eu": "EXP-0415",
  "rp-textiles-kr": "EXP-0409",
  "rp-eng-us": "EXP-0421",
};
