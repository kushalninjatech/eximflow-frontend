/**
 * Country-pack helpers (plan §7): labels follow the pack, never India-by-default. The UI asks for a *term*
 * ("export declaration") and gets the pack's own word ("Shipping bill", "EEI", "Export declaration (MRN)").
 * Pack metadata comes from `GET /country-packs/{code}` (useCountryPack); the tables here cover the terms the
 * API doesn't name yet and serve as fallbacks while it loads.
 */
import type { CountryPack, RegistrationType } from "@/lib/api/me";
import { EU_MEMBERS } from "@/lib/api/me/packs-fixtures";

export { packRequiredDocuments, PACKS_WITH_DOCUMENTS, type PackDocument, type TradeDirection } from "@/lib/pack-documents";

export type PackTerm =
  | "exportDeclaration"
  | "importDeclaration"
  | "exportDeclarationShort"
  | "taxId"
  | "traderId"
  | "customsSystem"
  | "tariff"
  | "proceedsCertificate"
  | "remittance";

/** Generic wording used when a pack has no term of its own. */
export const GENERIC_TERMS: Record<PackTerm, string> = {
  exportDeclaration: "Export declaration",
  importDeclaration: "Import declaration",
  exportDeclarationShort: "Export declaration",
  taxId: "Tax id",
  traderId: "Trader id",
  customsSystem: "Customs system",
  tariff: "Tariff",
  proceedsCertificate: "Proceeds certificate",
  remittance: "Inward remittance",
};

const TERMS: Record<string, Partial<Record<PackTerm, string>>> = {
  IN: {
    exportDeclaration: "Shipping bill",
    exportDeclarationShort: "SB",
    importDeclaration: "Bill of entry",
    taxId: "GSTIN",
    traderId: "IEC",
    customsSystem: "ICEGATE",
    tariff: "ITC-HS",
    proceedsCertificate: "e-BRC",
    remittance: "IRM",
  },
  US: { exportDeclaration: "EEI", exportDeclarationShort: "EEI", importDeclaration: "Entry summary (CBP 7501)", taxId: "EIN", traderId: "EIN", customsSystem: "ACE", tariff: "Schedule B" },
  EU: { exportDeclaration: "Export declaration (MRN)", exportDeclarationShort: "MRN", importDeclaration: "Import declaration", taxId: "VAT number", traderId: "EORI", customsSystem: "AES", tariff: "Combined Nomenclature" },
  AE: { exportDeclaration: "Export declaration", importDeclaration: "Import declaration", taxId: "TRN", traderId: "Customs client code", customsSystem: "Mirsal 2", tariff: "GCC Common Customs Tariff" },
  CN: { exportDeclaration: "Export customs declaration", importDeclaration: "Import customs declaration", taxId: "USCC", traderId: "Customs registration code", customsSystem: "Single Window", tariff: "China Customs Tariff" },
  VN: { exportDeclaration: "Export declaration", importDeclaration: "Import declaration", taxId: "Tax code (MST)", traderId: "Tax code (MST)", customsSystem: "VNACCS", tariff: "Vietnam Customs Tariff" },
  KE: { exportDeclaration: "Export entry", exportDeclarationShort: "Entry", importDeclaration: "Import entry", taxId: "KRA PIN", traderId: "KRA PIN", customsSystem: "iCMS", tariff: "EAC CET" },
  BR: { exportDeclaration: "DU-E", exportDeclarationShort: "DU-E", importDeclaration: "DUIMP", taxId: "CNPJ", traderId: "RADAR", customsSystem: "Siscomex", tariff: "NCM" },
  TR: { exportDeclaration: "Export declaration", importDeclaration: "Import declaration", taxId: "VKN", traderId: "VKN", customsSystem: "BILGE", tariff: "GTİP" },
  MX: { exportDeclaration: "Pedimento", importDeclaration: "Pedimento", taxId: "RFC", customsSystem: "VUCEM", tariff: "TIGIE" },
  JP: { taxId: "Corporate number", customsSystem: "NACCS" },
  ZA: { exportDeclaration: "SAD 500", importDeclaration: "SAD 500", taxId: "VAT number", customsSystem: "SARS eFiling" },
  GB: { exportDeclaration: "Export declaration (CDS)", exportDeclarationShort: "MRN", importDeclaration: "Import declaration (CDS)", taxId: "VAT number", traderId: "EORI", customsSystem: "CDS", tariff: "UK Global Tariff" },
};

/** Pack code for a country: EU member states use the EU pack; unknown countries use the global pack. */
export function packCodeFor(country: string | null | undefined): string {
  const c = (country ?? "").toUpperCase();
  if (EU_MEMBERS.has(c)) return "EU";
  return c || "_global";
}

/**
 * The pack's word for a term. Prefers the loaded pack metadata (declaration names), then the table, then generic.
 *   packTerm("IN", "exportDeclaration") → "Shipping bill"
 *   packTerm("DE", "exportDeclaration") → "Export declaration (MRN)"
 */
export function packTerm(countryOrPack: string | null | undefined, term: PackTerm, pack?: CountryPack | null): string {
  if (pack && term === "taxId" && pack.tax_ids[0]) return pack.tax_ids[0].name;
  if (pack && term === "tariff" && pack.tariff) return TERMS[pack.code]?.tariff ?? pack.tariff;
  if (pack && term === "customsSystem" && pack.customs_systems[0]) return pack.customs_systems[0];
  if (pack && term === "proceedsCertificate" && pack.realisation?.certificate) return pack.realisation.certificate.name;
  if (pack && term === "remittance" && pack.remittance) return pack.remittance.short_name;
  const code = pack?.code ?? packCodeFor(countryOrPack);
  return TERMS[code]?.[term] ?? GENERIC_TERMS[term];
}

/** The incentive programmes a pack offers (RoDTEP, Duty drawback, Inward processing…); empty while it loads. */
export function packIncentives(pack: CountryPack | null | undefined): { code: string; name: string }[] {
  return (pack?.programmes ?? []).map(({ code, name }) => ({ code, name }));
}

/** Whether the pack tracks realisation of export proceeds (e.g. India's EDPMS / e-BRC). */
export function realisesProceeds(pack: CountryPack | null | undefined): boolean {
  return !!pack?.realises_proceeds;
}

/* ---------------- PackForm field schema ---------------- */

/** One field PackForm renders. Data, not code: a new country needs new metadata only. */
export interface PackField {
  key: string;
  label: string;
  /** Shape description ("15 characters, e.g. 27AAACM1234A1Z5"). */
  hint: string;
  kind: "text" | "date";
  required: boolean;
  /** Several values allowed (AD codes, one per port). */
  multiple: boolean;
  /** Printed as the company's id on trade documents. */
  onTradeDocuments: boolean;
  /** The registration lapses: PackForm asks for an expiry date too. */
  expires: boolean;
}

/**
 * Fields for a company's registrations in a country (Settings › Registrations, onboarding).
 * Each registration type gives a number field, plus an expiry date when it lapses.
 */
export function registrationFields(types: readonly RegistrationType[], opts: { required?: readonly string[] } = {}): PackField[] {
  const required = new Set(opts.required ?? []);
  const out: PackField[] = [];
  for (const t of types) {
    out.push({ key: t.code, label: t.name, hint: t.hint, kind: "text", required: required.has(t.code), multiple: t.multiple, onTradeDocuments: t.on_trade_documents, expires: t.expires });
    if (t.expires) out.push({ key: `${t.code}.expires_on`, label: t.name, hint: "", kind: "date", required: false, multiple: false, onTradeDocuments: false, expires: false });
  }
  return out;
}

/** Tax-id fields for a party in a country (party forms): one per tax id the pack knows. */
export function taxIdFields(pack: CountryPack | null | undefined): PackField[] {
  return (pack?.tax_ids ?? []).map((t) => ({ key: t.code, label: t.name, hint: "", kind: "text" as const, required: false, multiple: false, onTradeDocuments: true, expires: false }));
}
