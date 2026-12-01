/**
 * Synthetic country-pack metadata for mock mode, shaped like `GET /country-packs`, `GET /country-packs/{code}`
 * and `GET /registration-types`. Names follow each jurisdiction's own vocabulary; nothing here is customer data.
 */
import type { Schema } from "@/lib/api/core/typed";

type Detail = Schema<"CountryPackDetail">;
type RegType = Schema<"RegistrationTypeRead">;

interface PackSeed {
  code: string;
  name: string;
  currency: string;
  fy: number;
  tariff: string;
  taxIds: [string, string][];
  declarations: [string, string][];
  registrations?: RegType[];
  customs?: string[];
  realises?: boolean;
  programmes?: [string, string, string[]][];
  remittance?: Detail["remittance"];
  realisation?: Detail["realisation"];
}

const reg = (code: string, name: string, hint: string, o: Partial<RegType> = {}): RegType => ({ code, name, hint, expires: false, multiple: false, on_trade_documents: false, ...o });

const SEEDS: PackSeed[] = [
  {
    code: "IN",
    name: "India",
    currency: "INR",
    fy: 4,
    tariff: "ITC-HS",
    taxIds: [["GSTIN", "GSTIN"], ["PAN", "PAN"]],
    declarations: [["SB", "Shipping bill"], ["BE", "Bill of entry"]],
    registrations: [
      reg("IEC", "Importer-exporter code (IEC)", "10 characters, as issued by DGFT", { on_trade_documents: true }),
      reg("GSTIN", "GSTIN", "15 characters, e.g. 27AAACM1234A1Z5", { on_trade_documents: true }),
      reg("AD_CODE", "AD code", "14 digits, one per port", { multiple: true }),
      reg("LUT", "Letter of undertaking (LUT)", "ARN as issued", { expires: true }),
      reg("RCMC", "RCMC", "as issued by the export promotion council", { expires: true }),
    ],
    customs: ["ICEGATE"],
    realises: true,
    programmes: [["RODTEP", "RoDTEP", ["rodtep_claimed"]], ["DBK", "Duty drawback", ["drawback_sr_no"]]],
    remittance: { name: "Inward remittance", short_name: "IRM", reference_label: "IRM number", bank_code_label: "AD code", branch_code_label: "IFSC", purpose_codes: [{ code: "P0102", name: "Export of goods", certificate_eligible: true }], sources: [], notes: [] },
    realisation: {
      name: "Export proceeds realisation",
      stages: [
        { code: "shipped", name: "Shipped", recorded_by: "customs", reference_label: "Shipping bill" },
        { code: "realised", name: "Realised", recorded_by: "bank", reference_label: "IRM number" },
        { code: "certified", name: "e-BRC issued", recorded_by: "dgft", reference_label: "e-BRC number" },
      ],
      filing_name: "EDPMS",
      default_months: 15,
      certificate: { name: "e-BRC", completes_stage: "certified", sources: [], notes: [] },
      notes: [],
    },
  },
  {
    code: "US",
    name: "United States",
    currency: "USD",
    fy: 1,
    tariff: "HTSUS",
    taxIds: [["EIN", "EIN"]],
    declarations: [["EEI", "Electronic Export Information (AESDirect)"], ["CBP_7501", "Entry summary (CBP Form 7501)"], ["ISF", "Importer Security Filing (10+2)"]],
    registrations: [reg("EIN", "Employer identification number (EIN)", "9 digits, e.g. 12-3456789", { on_trade_documents: true })],
    customs: ["ACE"],
  },
  {
    code: "EU",
    name: "European Union",
    currency: "EUR",
    fy: 1,
    tariff: "Combined Nomenclature (TARIC)",
    taxIds: [["EORI", "EORI"], ["VAT", "VAT number"]],
    declarations: [["EX", "Export declaration (MRN)"], ["IM", "Import declaration"]],
    registrations: [
      reg("EORI", "EORI number", "country code + up to 15 characters, e.g. DE123456789012345", { on_trade_documents: true }),
      reg("VAT", "VAT number", "country code + national number, e.g. DE123456789", { on_trade_documents: true }),
      reg("AEO", "AEO certificate", "as issued", { expires: true }),
    ],
    customs: ["AES", "ATLAS"],
  },
  {
    code: "AE",
    name: "United Arab Emirates",
    currency: "AED",
    fy: 1,
    tariff: "GCC Common Customs Tariff",
    taxIds: [["TRN", "Tax registration number (TRN)"]],
    declarations: [["EXP", "Export declaration"], ["IMP", "Import declaration"]],
    registrations: [reg("TRN", "Tax registration number (TRN)", "15 digits", { on_trade_documents: true }), reg("CUSTOMS_CODE", "Customs client code", "as issued by the emirate's customs")],
    customs: ["Mirsal 2"],
  },
  {
    code: "CN",
    name: "China",
    currency: "CNY",
    fy: 1,
    tariff: "China Customs Tariff",
    taxIds: [["USCC", "Unified social credit code"]],
    declarations: [["EXP", "Export customs declaration"], ["IMP", "Import customs declaration"]],
    customs: ["Single Window"],
  },
  {
    code: "VN",
    name: "Vietnam",
    currency: "VND",
    fy: 1,
    tariff: "Vietnam Customs Tariff",
    taxIds: [["MST", "Tax code (MST)"]],
    declarations: [["EXP", "Export declaration"], ["IMP", "Import declaration"]],
    customs: ["VNACCS"],
  },
  {
    code: "KE",
    name: "Kenya",
    currency: "KES",
    fy: 7,
    tariff: "EAC Common External Tariff",
    taxIds: [["KRA_PIN", "KRA PIN"]],
    declarations: [["EXP", "Export entry"], ["IMP", "Import entry"]],
    customs: ["iCMS"],
  },
  {
    code: "MX",
    name: "Mexico",
    currency: "MXN",
    fy: 1,
    tariff: "TIGIE",
    taxIds: [["RFC", "RFC"]],
    declarations: [["PED", "Pedimento"]],
    customs: ["VUCEM"],
  },
  {
    code: "JP",
    name: "Japan",
    currency: "JPY",
    fy: 4,
    tariff: "Japan Customs Tariff",
    taxIds: [["CORP_NO", "Corporate number"]],
    declarations: [["EXP", "Export declaration"], ["IMP", "Import declaration"]],
    customs: ["NACCS"],
  },
  {
    code: "ZA",
    name: "South Africa",
    currency: "ZAR",
    fy: 3,
    tariff: "SACU Tariff",
    taxIds: [["VAT", "VAT number"]],
    declarations: [["SAD500", "Customs clearance declaration (SAD 500)"]],
    customs: ["SARS eFiling"],
  },
];

export const MOCK_HOME_PACK = "IN";
export const MOCK_ENABLED_PACKS = ["IN", "US", "EU", "AE"];

function detail(s: PackSeed, enabled: readonly string[], home: string): Detail {
  return {
    code: s.code,
    name: s.name,
    default_currency: s.currency,
    home: s.code === home,
    enabled: enabled.includes(s.code),
    realises_proceeds: !!s.realises,
    incentive_programmes: s.programmes?.length ?? 0,
    parameters: 0,
    fiscal_year_start_month: s.fy,
    tariff: s.tariff,
    tax_ids: s.taxIds.map(([code, name]) => ({ code, name })),
    declarations: s.declarations.map(([code, name]) => ({ code, name })),
    registrations: (s.registrations ?? []).map(({ code, name }) => ({ code, name })),
    customs_systems: s.customs ?? [],
    programmes: (s.programmes ?? []).map(([code, name, declaration_fields]) => ({ code, name, declaration_fields })),
    realisation: s.realisation ?? null,
    remittance: s.remittance ?? null,
    parameters_list: [],
    notes: [],
    sources: [],
  };
}

export function mockPackDetails(enabled: readonly string[], home: string): Detail[] {
  return SEEDS.map((s) => detail(s, enabled, home));
}

export function mockRegistrationTypes(country: string): RegType[] {
  const seed = SEEDS.find((s) => s.code === country) ?? SEEDS.find((s) => s.code === "EU" && EU_MEMBERS.has(country));
  const own = seed?.registrations ?? seed?.taxIds.map(([code, name]) => reg(code, name, "as issued", { on_trade_documents: true })) ?? [];
  return [...own, reg("OTHER", "Other registration", "as issued", { expires: true })];
}

export const EU_MEMBERS = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);
