import type { PackParameter } from "./logic";

const p = (key: string, label: string, value: string, unit: string | null, from: string | null, to: string | null, o: Partial<PackParameter> = {}): PackParameter => ({ key, label, value, unit, effective_from: from, effective_to: to, applies_to: null, current: false, sources: [], verify: null, ...o });

/** Effective-dated parameters per pack (synthetic values shaped like the backend's ADR 0105 parameters). */
export const PACK_PARAMETERS: Record<string, PackParameter[]> = {
  IN: [
    p("realisation_period_months", "Export proceeds realisation period", "9", "months", "2015-04-01", "2022-03-31", { sources: ["RBI Master Direction on Export of Goods and Services"] }),
    p("realisation_period_months", "Export proceeds realisation period", "15", "months", "2022-04-01", null, { sources: ["RBI Master Direction on Export of Goods and Services"] }),
    p("rodtep_rate_chemicals_pct", "RoDTEP rate, chapter 29 (organic chemicals)", "0.9", "%", "2024-01-01", "2026-12-31", { applies_to: "HS 29", sources: ["DGFT RoDTEP schedule"], verify: "Rates are revised by notification; confirm against the current schedule." }),
    p("rodtep_rate_chemicals_pct", "RoDTEP rate, chapter 29 (organic chemicals)", "1.1", "%", "2027-01-01", null, { applies_to: "HS 29", sources: ["DGFT RoDTEP schedule (announced)"] }),
    p("lut_validity", "LUT validity", "1", "financial year", "2017-07-01", null, { sources: ["CGST Rules, rule 96A"] }),
  ],
  US: [
    p("eei_threshold_usd", "EEI filing threshold per Schedule B line", "2500", "USD", "2008-01-01", null, { sources: ["15 CFR 30.37(a)"] }),
  ],
  EU: [
    p("ens_lead_time_hours", "ENS lead time, deep-sea containers", "24", "hours", "2021-03-15", null, { sources: ["ICS2 release 3"] }),
    p("export_declaration_threshold_eur", "Oral/simplified export declaration limit", "1000", "EUR", "2016-05-01", null, { sources: ["UCC Delegated Regulation art. 137"] }),
  ],
  GB: [
    p("vat_rate_pct", "VAT standard rate", "20", "%", "2011-01-04", null, { sources: ["VAT Act 1994, s. 2"] }),
  ],
  BR: [
    p("reintegra_rate_pct", "Reintegra credit on exported manufactured goods", "0.1", "%", "2018-06-01", null, { sources: ["Decreto 9.393/2018"], verify: "The rate changes by decree; confirm before claiming." }),
  ],
  TR: [
    p("vat_rate_pct", "VAT standard rate", "20", "%", "2023-07-10", null, { sources: ["KDV Kanunu"] }),
  ],
  KE: [
    p("idf_fee_pct", "Import declaration fee", "2.5", "%", "2023-07-01", null, { sources: ["Miscellaneous Fees and Levies Act"] }),
  ],
  AE: [
    p("vat_rate_pct", "VAT standard rate", "5", "%", "2018-01-01", null, { sources: ["Federal Decree-Law No. 8 of 2017"] }),
  ],
};

/** Packs that exist (codes with a deep pack); anything else is 422 pack_not_found. */
export const KNOWN_PACKS = ["IN", "US", "EU", "GB", "AE", "BR", "CN", "VN", "TR", "BD", "KE", "NG", "ZA", "MX", "CA", "JP", "KR", "TH", "ID", "EG", "MA"];
