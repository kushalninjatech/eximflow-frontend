/**
 * Documents each country pack requires for a shipment (plan §7: "required documents come from packs").
 *
 * MOCK: `CountryPackDetail` in openapi.json carries no required-documents list yet; this table is the frontend's
 * metadata until it does, and is used in both adapters. Codes are the document-type codes of `GET /document-types`
 * (CI, PL, BL, COO, EXPORT_DECL…) so screens can link a requirement to the shipment's documents; `name` is the
 * pack's own word for it ("Shipping bill", "EEI", "DU-E"). Data, not code: a new country is a new entry.
 */
export type TradeDirection = "export" | "import";

export interface PackDocument {
  /** Document-type code (GET /document-types). */
  code: string;
  /** The pack's name for it. */
  name: string;
  /** When it applies, in plain words ("goods over USD 2,500 per Schedule B line"). Absent = always. */
  when?: string;
}

const CI: PackDocument = { code: "CI", name: "Commercial invoice" };
const PL: PackDocument = { code: "PL", name: "Packing list" };
const BL: PackDocument = { code: "BL", name: "Bill of lading or air waybill" };
const COO = (name = "Certificate of origin", when?: string): PackDocument => ({ code: "COO", name, when });
const EXPORT = (name: string, when?: string): PackDocument => ({ code: "EXPORT_DECL", name, when });
const IMPORT = (name: string, when?: string): PackDocument => ({ code: "IMPORT_DECL", name, when });
const INS: PackDocument = { code: "INS", name: "Insurance certificate", when: "CIF and CIP sales" };

const TABLE: Record<string, Record<TradeDirection, PackDocument[]>> = {
  IN: {
    export: [CI, PL, EXPORT("Shipping bill"), BL, COO("Certificate of origin", "when the buyer claims a preference"), { code: "OTHER", name: "Export declaration form (EDF)", when: "goods not paid in advance" }],
    import: [CI, PL, IMPORT("Bill of entry"), BL, INS],
  },
  US: {
    export: [CI, PL, EXPORT("Electronic Export Information (EEI)", "over USD 2,500 per Schedule B line, or a licence applies"), BL],
    import: [CI, PL, IMPORT("Entry summary (CBP Form 7501)"), { code: "OTHER", name: "Importer Security Filing (10+2)", when: "ocean shipments, 24 h before loading" }, BL],
  },
  EU: {
    export: [CI, PL, EXPORT("Export declaration (MRN / EAD)"), BL, COO("Statement on origin (REX)", "preferential origin")],
    import: [CI, PL, IMPORT("Customs declaration for release (H1)"), { code: "OTHER", name: "Entry summary declaration (ICS2)", when: "before loading at the origin port" }, BL],
  },
  GB: {
    export: [CI, PL, EXPORT("Export declaration (CDS)"), BL, COO("Statement on origin", "preferential origin")],
    import: [CI, PL, IMPORT("Import declaration (CDS)"), { code: "OTHER", name: "Entry summary declaration (S&S GB)" }, BL],
  },
  AE: {
    export: [CI, PL, EXPORT("Export declaration (Mirsal 2)"), BL, COO("Certificate of origin (chamber of commerce)")],
    import: [CI, PL, IMPORT("Import declaration (Mirsal 2)"), BL, COO("Certificate of origin")],
  },
  BR: {
    export: [CI, PL, EXPORT("Declaração Única de Exportação (DU-E)"), { code: "OTHER", name: "Nota fiscal eletrônica (NF-e)" }, BL],
    import: [CI, PL, IMPORT("Declaração Única de Importação (DUIMP)"), { code: "OTHER", name: "Import licence (LI)", when: "controlled goods" }, BL],
  },
  CN: {
    export: [CI, PL, EXPORT("Export goods declaration (出口货物报关单)"), BL, COO("Certificate of origin (CCPIT)", "when the buyer asks")],
    import: [CI, PL, IMPORT("Import goods declaration (进口货物报关单)"), BL, { code: "OTHER", name: "CIQ inspection certificate", when: "goods under inspection" }],
  },
  VN: {
    export: [CI, PL, EXPORT("Export declaration (tờ khai xuất khẩu)"), BL, COO("Certificate of origin (C/O)", "preferential origin")],
    import: [CI, PL, IMPORT("Import declaration (tờ khai nhập khẩu)"), BL, COO("Certificate of origin (C/O)", "claiming a preference")],
  },
  KE: {
    export: [CI, PL, EXPORT("Export entry (iCMS)"), BL, COO("Certificate of origin (KNCCI)"), { code: "PHYTO", name: "Phytosanitary certificate (KEPHIS)", when: "plants and fresh produce" }],
    import: [CI, PL, IMPORT("Import entry (iCMS)"), { code: "OTHER", name: "Import declaration form (IDF)" }, { code: "INSP", name: "Certificate of conformity (PVoC)", when: "regulated products" }, BL],
  },
  TR: {
    export: [CI, PL, EXPORT("Export declaration (ihracat beyannamesi)"), BL, COO("EUR.1 movement certificate", "EU and FTA buyers")],
    import: [CI, PL, IMPORT("Import declaration (ithalat beyannamesi)"), BL, COO("Certificate of origin")],
  },
  _global: {
    export: [CI, PL, EXPORT("Export declaration"), BL],
    import: [CI, PL, IMPORT("Import declaration"), BL],
  },
};

const EU_MEMBERS = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);

/** Packs with their own required-documents list (others use the global list). */
export const PACKS_WITH_DOCUMENTS = Object.keys(TABLE).filter((k) => k !== "_global");

/**
 * The documents a country's pack requires for one direction of trade:
 *   packRequiredDocuments("IN", "export") → Commercial invoice, Packing list, Shipping bill, …
 *   packRequiredDocuments("DE", "import") → … Customs declaration for release (H1) (the EU pack)
 */
export function packRequiredDocuments(countryOrPack: string | null | undefined, direction: TradeDirection): PackDocument[] {
  const c = (countryOrPack ?? "").toUpperCase();
  const code = EU_MEMBERS.has(c) ? "EU" : c;
  return (TABLE[code] ?? TABLE._global)[direction];
}
