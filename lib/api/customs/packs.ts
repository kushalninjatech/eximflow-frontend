/**
 * The country packs' customs declarations as the backend defines them (`app/packs/<cc>/pack.py`,
 * `app/packs/customs.py`, `app/packs/in_/customs.py`), for the mock's `GET /customs-declaration-types` and its
 * server-side validation. India has detailed shipping bill and bill of entry schemas; the others use the generic
 * schema for their direction today, so their forms show the generic fields until their packs add more. Nothing
 * here decides what the UI shows in http mode: the API's metadata does.
 */
import type { DeclarationRule, IssueOut, PackFieldSpec, ValidationSchema } from "./logic";
import { DRAWBACK_SCHEMES, shippingBillFacts } from "./logic";
import type { CustomsEffect, DeclarationType, EventKind, TradeDirection } from "./types";

export interface PackSchema extends ValidationSchema {
  value_basis: string | null;
  value_basis_label: string;
  events: readonly EventKind[];
  notes: readonly string[];
  facts?: typeof shippingBillFacts;
}

interface PackDeclaration {
  code: string;
  name: string;
  direction: TradeDirection;
  system: string | null;
  schema: PackSchema | null;
}

/* ------------------------------------------------------------------ */
/* generic                                                             */
/* ------------------------------------------------------------------ */

const ev = (code: string, name: string, effect: CustomsEffect, ref_label: string | null = null, ref_required = false): EventKind => ({ code, name, effect, ref_label, ref_required });

const GENERIC_EVENTS = [ev("release", "Released by customs", "cleared", "Release reference"), ev("exit", "Goods exited", "exited", "Exit or manifest reference"), ev("amendment", "Declaration amended", "amended", "Amendment reference")];

const generic = (valueBasis: string, events: EventKind[]): PackSchema => ({
  number_label: "Declaration number",
  number_hint: "",
  office_label: "Customs office",
  office_hint: "",
  value_basis: valueBasis,
  value_basis_label: "Value",
  value_tolerance: "1",
  fields: [],
  line_fields: [],
  events,
  notes: [],
});

const GENERIC_EXPORT = generic("FOB", GENERIC_EVENTS);
const GENERIC_IMPORT = generic("CIF", GENERIC_EVENTS.filter((e) => e.code !== "exit"));

/* ------------------------------------------------------------------ */
/* India identifiers (packs/in_/tax_ids.py, registrations.py)          */
/* ------------------------------------------------------------------ */

const PAN_BODY = "[A-Z]{3}[PCHFATBLJG][A-Z](?!0000)\\d{4}[A-Z]";
const ALNUM36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Luhn mod 36 over 0-9A-Z (the GSTIN check character). */
export function luhnMod36Valid(value: string): boolean {
  const n = ALNUM36.length;
  let factor = 1;
  let total = 0;
  for (let i = value.length - 1; i >= 0; i--) {
    const code = ALNUM36.indexOf(value[i]);
    if (code < 0) return false;
    let addend = code * factor;
    addend = Math.floor(addend / n) + (addend % n);
    total += addend;
    factor = factor === 1 ? 2 : 1;
  }
  return total % n === 0;
}

/** The check character that makes `first14` a valid GSTIN. */
export function gstinCheckChar(first14: string): string {
  for (const c of ALNUM36) if (luhnMod36Valid(first14 + c)) return c;
  throw new Error("no check character");
}

const normaliseId = (raw: string) => raw.toUpperCase().replace(/[\s.-]/g, "");
const GST_STATES = new Set([...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, "0")), "97"]);

function idCheck(name: string, hint: string, pattern: RegExp, extra?: (v: string) => string | null) {
  return (raw: string): { value: string } | { error: string } => {
    const value = normaliseId(raw);
    if (!value) return { error: `${name} is required.` };
    if (!pattern.test(value)) return { error: `${name} doesn't look right: ${hint}.` };
    const problem = extra?.(value);
    return problem ? { error: problem } : { value };
  };
}

export const validateIec = (raw: string) => {
  const pan = idCheck("IEC", "the firm's PAN", new RegExp(`^${PAN_BODY}$`))(raw);
  return "value" in pan ? pan : idCheck("IEC", "the firm's PAN", /^\d{10}$/)(raw);
};
export const validateGstin = idCheck("GSTIN", "2-digit state code, PAN, entity number, Z, check character", new RegExp(`^\\d{2}${PAN_BODY}[1-9A-Z]Z[0-9A-Z]$`), (v) =>
  !GST_STATES.has(v.slice(0, 2)) ? `GSTIN can't start with ${v.slice(0, 2)}: that isn't a GST state code.` : !luhnMod36Valid(v) ? "GSTIN's check character doesn't match; check for a typo." : null,
);
export const validateAdCode = idCheck("AD code", "14 digits", /^\d{14}$/);
export const validateLutArn = idCheck("LUT ARN", "15 characters, starting with two letters", /^[A-Z]{2}[0-9A-Z]{13}$/);

/** ITC-HS for India: 8 digits (dots and spaces allowed). */
function indiaTariff(code: string): string | null {
  return /^\d{8}$/.test(code.replace(/[.\s]/g, "")) ? null : "Tariff codes in India are 8 digits (ITC-HS).";
}

/** Generic HS check for other packs: 6 to 10 digits. */
function hsTariff(code: string): string | null {
  return /^\d{6,10}$/.test(code.replace(/[.\s]/g, "")) ? null : "A tariff code is 6 to 10 digits.";
}

/* ------------------------------------------------------------------ */
/* India: shipping bill and bill of entry (packs/in_/customs.py)       */
/* ------------------------------------------------------------------ */

export const SCHEME_CODES: Readonly<Record<string, string>> = { "00": "Free shipping bill", "03": "Advance authorisation", "19": "Drawback", "41": "Drawback and advance authorisation", "60": "Drawback and RoSCTL" };
const LICENCE_SCHEMES = new Set(["03", "41"]);

const f = (key: string, label: string, kind: PackFieldSpec["kind"], o: Partial<PackFieldSpec> = {}): PackFieldSpec => ({ key, label, kind, required: false, choices: [], hint: "", ...o });
const ch = (pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));

const SB_FIELDS: PackFieldSpec[] = [
  f("sb_type", "Shipping bill type", "choice", { required: true, choices: ch([["free", "Free"], ["dutiable", "Dutiable"], ["drawback", "Drawback"], ["ex_bond", "Ex-bond"]]) }),
  f("igst_status", "IGST", "choice", { required: true, choices: ch([["lut", "Under LUT, without IGST"], ["bond", "Under bond, without IGST"], ["igst_paid", "On payment of IGST"], ["not_applicable", "Not applicable (non-GST goods)"]]) }),
  f("lut_arn", "LUT ARN", "text", { hint: "15 characters, starting with two letters", normalise: validateLutArn }),
  f("igst_amount", "IGST paid (INR)", "decimal"),
  f("ad_code", "AD code", "text", { hint: "14 digits", normalise: validateAdCode }),
  f("iec", "IEC", "text", { hint: "10 characters", normalise: validateIec }),
  f("gstin", "GSTIN", "text", { hint: "15 characters", normalise: validateGstin }),
];

const SB_LINE_FIELDS: PackFieldSpec[] = [
  f("scheme_code", "Scheme code", "text", { pattern: "\\d{2}", hint: "two digits" }),
  f("rodtep", "RoDTEP claimed", "bool"),
  f("drawback", "Drawback claimed", "bool"),
  f("drawback_serial_no", "Drawback serial number", "text", { max_length: 20, pattern: "[0-9A-Z]{1,20}", hint: "as in the drawback schedule" }),
  f("licence_type", "Licence", "choice", { choices: ch([["AA", "Advance authorisation"], ["EPCG", "EPCG authorisation"], ["DFIA", "Duty-free import authorisation"]]) }),
  f("licence_number", "Licence number", "text", { max_length: 40 }),
];

const e = (field: string, code: string, message: string): IssueOut => ({ field, code, message, severity: "error" });
const w = (field: string, code: string, message: string): IssueOut => ({ field, code, message, severity: "warning" });

const igst: DeclarationRule = (d) => {
  const out: IssueOut[] = [];
  const status = d.data.igst_status;
  if (status === "lut" && !d.data.lut_arn) out.push(e("data.lut_arn", "lut_arn_required", "Exports under LUT need the LUT's ARN."));
  if (status === "igst_paid" && !d.data.igst_amount) out.push(e("data.igst_amount", "igst_amount_required", "Exports on payment of IGST need the IGST amount."));
  if ((status === "lut" || status === "bond" || status === "not_applicable") && d.data.igst_amount) out.push(e("data.igst_amount", "igst_amount_unexpected", "No IGST is paid on exports under LUT or bond; remove the IGST amount."));
  return out;
};

const schemes: DeclarationRule = (d) => {
  const out: IssueOut[] = [];
  for (const line of d.lines) {
    const prefix = `lines.${line.line_no}.data`;
    const scheme = line.data.scheme_code;
    let drawback = line.data.drawback === true;
    if (typeof scheme === "string") {
      if (!(scheme in SCHEME_CODES)) out.push(w(`${prefix}.scheme_code`, "scheme_code_unknown", `Scheme code ${scheme} isn't one we know; check it with your customs broker.`));
      drawback = drawback || DRAWBACK_SCHEMES.has(scheme);
      if (LICENCE_SCHEMES.has(scheme) && !line.data.licence_number) out.push(e(`${prefix}.licence_number`, "licence_required", `Scheme ${scheme} exports against a licence: add its number.`));
      if (scheme === "00" && line.data.drawback === true) out.push(e(`${prefix}.drawback`, "free_with_drawback", "A free shipping bill item (scheme 00) doesn't claim drawback."));
    }
    if (drawback && !line.data.drawback_serial_no) out.push(e(`${prefix}.drawback_serial_no`, "drawback_serial_required", "Items claiming drawback need the drawback serial number."));
    if (!!line.data.licence_type !== !!line.data.licence_number) out.push(e(`${prefix}.${line.data.licence_type ? "licence_number" : "licence_type"}`, "licence_incomplete", "Give both the licence type and its number."));
  }
  return out;
};

const sbType: DeclarationRule = (d) => {
  const claims = d.lines.some((l) => l.data.drawback === true || DRAWBACK_SCHEMES.has(String(l.data.scheme_code ?? "")));
  return d.data.sb_type === "free" && claims ? [e("data.sb_type", "free_sb_with_drawback", "A free shipping bill doesn't claim drawback; file it as a drawback shipping bill.")] : [];
};

const PORT_CODE = "IN[A-Z]{3}[0-9A-Z]";

export const SHIPPING_BILL: PackSchema = {
  number_label: "Shipping bill number",
  number_pattern: "\\d{1,10}",
  number_usual: "\\d{7}",
  number_hint: "digits, usually 7",
  office_label: "Port code",
  office_pattern: PORT_CODE,
  office_hint: "6 characters, e.g. INNSA1",
  office_required_to_file: true,
  value_basis: "FOB",
  value_basis_label: "FOB value",
  value_tolerance: "1",
  fields: SB_FIELDS,
  line_fields: SB_LINE_FIELDS,
  events: [ev("leo", "Let export order (LEO)", "cleared"), ev("egm", "Export general manifest (EGM) filed", "exited", "EGM number", true), ev("amendment", "Shipping bill amended", "amended", "Amendment number")],
  rules: [igst, schemes, sbType],
  facts: shippingBillFacts,
  tariff: indiaTariff,
  notes: ["Your customs broker (CHA) files the shipping bill on ICEGATE; record its number, date and port here, then the LEO and EGM when they happen."],
};

export const BILL_OF_ENTRY: PackSchema = {
  number_label: "Bill of entry number",
  number_pattern: "\\d{1,10}",
  number_usual: "\\d{7}",
  number_hint: "digits, usually 7",
  office_label: "Port code",
  office_pattern: PORT_CODE,
  office_hint: "6 characters, e.g. INNSA1",
  office_required_to_file: true,
  value_basis: "CIF",
  value_basis_label: "Assessable value",
  value_tolerance: "1",
  fields: [f("boe_type", "Bill of entry type", "choice", { choices: ch([["home_consumption", "Home consumption"], ["warehousing", "Warehousing"], ["ex_bond", "Ex-bond"]]) }), f("iec", "IEC", "text", { hint: "10 characters", normalise: validateIec })],
  line_fields: [],
  events: [ev("ooc", "Out of charge", "cleared", "OOC number"), ev("amendment", "Bill of entry amended", "amended", "Amendment number")],
  tariff: indiaTariff,
  notes: [],
};

/* ------------------------------------------------------------------ */
/* the packs                                                           */
/* ------------------------------------------------------------------ */

const D = (code: string, name: string, direction: TradeDirection, system: string | null = null, schema: PackSchema | null = null): PackDeclaration => ({ code, name, direction, system, schema });

const PACKS: Readonly<Record<string, { currency: string; declarations: PackDeclaration[] }>> = {
  IN: { currency: "INR", declarations: [D("SHIPPING_BILL", "Shipping bill", "export", "ICEGATE", SHIPPING_BILL), D("BILL_OF_ENTRY", "Bill of entry", "import", "ICEGATE", BILL_OF_ENTRY)] },
  US: { currency: "USD", declarations: [D("EEI", "Electronic Export Information (AESDirect)", "export", "ACE"), D("CBP_3461", "Entry / immediate delivery (CBP Form 3461)", "import", "ACE"), D("CBP_7501", "Entry summary (CBP Form 7501)", "import", "ACE"), D("ISF", "Importer Security Filing (10+2)", "import", "ACE")] },
  EU: { currency: "EUR", declarations: [D("EXPORT_DECLARATION", "Export declaration (MRN / EAD)", "export", "AES"), D("EXIT_SUMMARY", "Exit summary declaration", "export"), D("IMPORT_DECLARATION", "Customs declaration for release (H1)", "import"), D("ENTRY_SUMMARY", "Entry summary declaration (ENS)", "import", "ICS2"), D("TRANSIT", "Transit declaration", "import", "NCTS")] },
  AE: { currency: "AED", declarations: [D("EXPORT_DECLARATION", "Export declaration", "export", "Mirsal 2 / ATLP"), D("IMPORT_DECLARATION", "Import declaration", "import", "Mirsal 2 / ATLP"), D("TRANSIT_DECLARATION", "Transit declaration", "import")] },
  GB: { currency: "GBP", declarations: [D("EXPORT_DECLARATION", "Export declaration (CDS)", "export", "CDS"), D("IMPORT_DECLARATION", "Import declaration (CDS)", "import", "CDS"), D("ENTRY_SUMMARY", "Entry summary declaration (S&S GB)", "import", "S&S GB")] },
  BR: { currency: "BRL", declarations: [D("DUE", "Declaração Única de Exportação (DU-E)", "export", "Portal Único Siscomex"), D("DUIMP", "Declaração Única de Importação (DUIMP)", "import", "Portal Único Siscomex")] },
  CN: { currency: "CNY", declarations: [D("EXPORT_DECLARATION", "Export goods declaration (出口货物报关单)", "export", "China International Trade Single Window"), D("IMPORT_DECLARATION", "Import goods declaration (进口货物报关单)", "import", "China International Trade Single Window")] },
  VN: { currency: "VND", declarations: [D("EXPORT_DECLARATION", "Export declaration (tờ khai xuất khẩu)", "export", "VNACCS/VCIS"), D("IMPORT_DECLARATION", "Import declaration (tờ khai nhập khẩu)", "import", "VNACCS/VCIS")] },
  TR: { currency: "TRY", declarations: [D("EXPORT_DECLARATION", "Export declaration (ihracat beyannamesi)", "export", "BILGE"), D("IMPORT_DECLARATION", "Import declaration (ithalat beyannamesi)", "import", "BILGE")] },
  MX: { currency: "MXN", declarations: [D("PEDIMENTO_EXPORT", "Pedimento de exportación", "export", "VUCEM"), D("PEDIMENTO_IMPORT", "Pedimento de importación", "import", "VUCEM"), D("MVE", "Manifestación de valor (MVE)", "import", "VUCEM")] },
  KE: { currency: "KES", declarations: [D("EXPORT_ENTRY", "Export entry", "export", "iCMS"), D("IMPORT_ENTRY", "Import entry", "import", "iCMS")] },
  JP: { currency: "JPY", declarations: [D("EXPORT_DECLARATION", "Export declaration (輸出申告)", "export", "NACCS"), D("IMPORT_DECLARATION", "Import declaration (輸入申告)", "import", "NACCS")] },
  CA: { currency: "CAD", declarations: [D("EXPORT_DECLARATION", "Export declaration", "export", "CERS"), D("CAD", "Commercial Accounting Declaration", "import", "CARM")] },
  _global: { currency: "USD", declarations: [D("EXPORT_DECLARATION", "Export declaration", "export"), D("IMPORT_DECLARATION", "Import declaration", "import")] },
};

export const EU_MEMBERS = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);

/** A country's own currency, for packs that cover several countries (or the global pack). */
const COUNTRY_CURRENCY: Readonly<Record<string, string>> = { GB: "GBP", CN: "CNY", VN: "VND", BR: "BRL", ZA: "ZAR", KR: "KRW", AU: "AUD", SA: "SAR", TR: "TRY", CH: "CHF", BG: "BGN", CZ: "CZK", DK: "DKK", HU: "HUF", PL: "PLN", RO: "RON", SE: "SEK" };

/** The pack code a country uses (EU members → EU; countries without a pack → the global pack). */
export function packOf(country: string | null | undefined): string {
  const c = (country ?? "").toUpperCase();
  if (!c || c === "_GLOBAL") return "_global";
  if (EU_MEMBERS.has(c)) return "EU";
  return c in PACKS ? c : "_global";
}

/** The currency customs values are declared in (`base_currency`): the pack's own, else the country's. */
export function customsCurrency(country: string): string {
  const pack = packOf(country);
  if (pack === country.toUpperCase()) return PACKS[pack].currency;
  return COUNTRY_CURRENCY[country.toUpperCase()] ?? PACKS[pack].currency;
}

export function schemaOf(decl: PackDeclaration): PackSchema {
  return decl.schema ?? (decl.direction === "export" ? GENERIC_EXPORT : GENERIC_IMPORT);
}

export function packDeclaration(country: string, code: string): PackDeclaration | null {
  return PACKS[packOf(country)].declarations.find((d) => d.code === code.trim().toUpperCase()) ?? null;
}

export function packDeclarationCodes(country: string): string[] {
  return PACKS[packOf(country)].declarations.map((d) => d.code);
}

/** `GET /customs-declaration-types?country=&direction=` as the backend answers it. */
export function declarationTypes(country: string, direction?: TradeDirection | null): DeclarationType[] {
  const code = country || "_global";
  return PACKS[packOf(code)].declarations
    .filter((d) => !direction || d.direction === direction)
    .map((d) => {
      const s = schemaOf(d);
      return {
        country: code,
        code: d.code,
        name: d.name,
        direction: d.direction,
        system: d.system,
        base_currency: customsCurrency(code),
        number_label: s.number_label,
        number_hint: s.number_hint,
        office_label: s.office_label,
        office_hint: s.office_hint,
        value_basis: s.value_basis,
        value_basis_label: s.value_basis_label,
        fields: s.fields.map(({ key, label, kind, required, choices, hint }) => ({ key, label, kind, required, choices, hint })),
        line_fields: s.line_fields.map(({ key, label, kind, required, choices, hint }) => ({ key, label, kind, required, choices, hint })),
        events: [...s.events],
        notes: [...s.notes],
      };
    });
}

/** The validator schema for a declaration type (the pack's full rules), with the pack's tariff check. */
export function validationSchema(country: string, code: string): PackSchema | null {
  const d = packDeclaration(country, code);
  if (!d) return null;
  const s = schemaOf(d);
  return { ...s, tariff: s.tariff ?? hsTariff };
}
