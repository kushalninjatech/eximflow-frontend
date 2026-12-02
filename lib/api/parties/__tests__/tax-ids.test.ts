import { describe, expect, it } from "vitest";
import {
  corporateNumberCheckDigit,
  normalizeTaxId,
  packFor,
  taxIdTypesFor,
  tradeDocumentIds,
  usccCheckChar,
  validateEin,
  validateEori,
  validateGstin,
  validateIec,
  validateMst,
  validatePan,
  validateTaxId,
  validateTaxIds,
  validateVat,
} from "../logic/tax-ids";
import { ALNUM36, iso7064Mod11_10, luhnCheckChar, luhnValid, mod97, weightedSum } from "../logic/checksums";
import { deVat, esVat, frVat, gstin, itVat, jpCorporate, mst, nlVat, plVat, uscc } from "../mock/ids";
import { partiesSeed } from "../mock/fixtures";

describe("check digits", () => {
  it("luhn mod 10 and mod 36", () => {
    expect(luhnValid("79927398713")).toBe(true);
    expect(luhnValid("79927398710")).toBe(false);
    expect(luhnCheckChar("7992739871")).toBe("3");
    const payload = "27AAPFU0939F1Z";
    expect(luhnValid(payload + luhnCheckChar(payload, ALNUM36), ALNUM36)).toBe(true);
  });

  it("mod 97 over letters, ISO 7064 mod 11,10 and weighted sums", () => {
    expect(mod97("GB82WEST12345698765432".slice(4) + "GB82")).toBe(1);
    expect(iso7064Mod11_10("13669598")).toBe("4"); // DE136695984 (cross-checked with the backend)
    expect(weightedSum("123", [1, 2, 3])).toBe(14);
  });
});

describe("India pack", () => {
  it("accepts a GSTIN with a valid state code and check character, normalising spacing", () => {
    const value = gstin("27", "AAPFU0939F");
    const r = validateGstin(value.slice(0, 5) + " " + value.slice(5).toLowerCase());
    expect(r).toMatchObject({ ok: true, value });
  });

  it("refuses a wrong check character, an unknown state code and a bad shape", () => {
    const good = gstin("27", "AAPFU0939F");
    const bad = good.slice(0, 14) + (good[14] === "A" ? "B" : "A");
    expect(validateGstin(bad)).toMatchObject({ ok: false, code: "tax_id_checksum" });
    expect(validateGstin(gstin("99", "AAPFU0939F"))).toMatchObject({ ok: false, code: "tax_id_prefix", params: { prefix: "99" } });
    expect(validateGstin("27AAPFU0939")).toMatchObject({ ok: false, code: "tax_id_format" });
  });

  it("PAN checks the holder type; IEC is the PAN or a legacy 10-digit code", () => {
    expect(validatePan("AAKCG4821Q").ok).toBe(true);
    expect(validatePan("AAKXG4821Q")).toMatchObject({ ok: false, code: "tax_id_format" });
    expect(validateIec("AAKCG4821Q").ok).toBe(true);
    expect(validateIec("0512345678").ok).toBe(true);
    expect(validateIec("05123")).toMatchObject({ ok: false, code: "tax_id_format" });
  });
});

describe("other packs", () => {
  it("EIN: 9 digits with an IRS campus prefix", () => {
    expect(validateEin("58-2201947")).toMatchObject({ ok: true, value: "582201947" });
    expect(validateEin("07-1234567")).toMatchObject({ ok: false, code: "tax_id_prefix" });
  });

  it("EU VAT per member state, with or without the prefix", () => {
    expect(validateVat("DE136695984")).toMatchObject({ ok: true, value: "DE136695984" });
    expect(validateVat("136695984", "DE")).toMatchObject({ ok: true, value: "DE136695984" });
    expect(validateVat("DE136695988")).toMatchObject({ ok: false, code: "tax_id_checksum" });
    for (const v of [deVat("81120455"), nlVat("85901233"), itVat("0123456"), esVat("B", "4612345"), frVat("552081317"), plVat("677123456")]) {
      expect(validateVat(v), v).toMatchObject({ ok: true, value: v });
    }
    expect(validateVat("EL094259216").ok).toBe(true); // Greece: VAT prefix EL, shape only
    expect(validateVat("XX123")).toMatchObject({ ok: false, code: "tax_id_format" });
  });

  it("EORI must start with the member state when it is known", () => {
    expect(validateEori("DE4471120098", "DE").ok).toBe(true);
    expect(validateEori("NL4471120098", "DE")).toMatchObject({ ok: false, code: "tax_id_prefix" });
    expect(validateEori("US123")).toMatchObject({ ok: false, code: "tax_id_prefix" });
  });

  it("USCC, Japan corporate number and Vietnam MST check digits", () => {
    const code = uscc("91330203MA2H4K7L1");
    expect(code[17]).toBe(usccCheckChar(code.slice(0, 17)));
    expect(validateTaxId("CN", { type: "USCC", value: code }).ok).toBe(true);
    expect(validateTaxId("CN", { type: "USCC", value: code.slice(0, 17) + (code[17] === "0" ? "1" : "0") })).toMatchObject({ ok: false, code: "tax_id_checksum" });
    const jp = jpCorporate("120001077358");
    expect(Number(jp[0])).toBe(corporateNumberCheckDigit("120001077358"));
    expect(validateTaxId("JP", { type: "CORPORATE_NUMBER", value: jp }).ok).toBe(true);
    const m = mst("010123456");
    expect(validateMst(m)).toMatchObject({ ok: true, value: m });
    // The MST algorithm is community-published: a mismatch is a warning, not an error.
    const wrong = m.slice(0, 9) + String((Number(m[9]) + 1) % 10);
    expect(validateMst(wrong)).toMatchObject({ ok: true, warning: "tax_id_checksum" });
    // 12-digit personal ids are accepted as the tax code too.
    expect(validateMst("001099012345").ok).toBe(true);
  });
});

describe("validateTaxIds (PackForm)", () => {
  it("resolves the pack from the party's country", () => {
    expect(packFor("DE")).toBe("EU");
    expect(packFor("in")).toBe("IN");
    expect(packFor("BR")).toBe("BR");
    expect(packFor("AR")).toBe("_global");
    expect(taxIdTypesFor("FR").map((t) => t.code)).toEqual(["VAT", "EORI"]);
    expect(taxIdTypesFor("GB").map((t) => t.code)).toEqual(["VAT", "EORI"]);
    expect(taxIdTypesFor("AR")).toEqual([]);
  });

  it("keeps untyped ids and every id in a country without a deep pack", () => {
    expect(validateTaxId("DE", { type: "other", value: "hrb 1234 " })).toMatchObject({ ok: true, type: "OTHER", value: "HRB1234" });
    expect(validateTaxId("AR", { type: "CUIT", value: "30-71234567-1" })).toMatchObject({ ok: true, type: "CUIT", value: "30712345671" });
  });

  it("refuses a type the pack doesn't know, listing the allowed ones", () => {
    const r = validateTaxId("US", { type: "VAT", value: "123" });
    expect(r).toMatchObject({ ok: false, code: "tax_id_type_unknown" });
    expect(r.params?.allowed).toBe("EIN, TAX, OTHER");
  });

  it("returns the normalised list, field issues by index, warnings and duplicates", () => {
    const m = mst("010123456");
    const wrong = m.slice(0, 9) + String((Number(m[9]) + 1) % 10);
    const r = validateTaxIds("VN", [{ type: "MST", value: m }, { type: "MST", value: m }, { type: "MST", value: wrong }, { type: "XYZ", value: "1" }]);
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual([
      { index: 1, field: "value", code: "tax_id_duplicate", params: { type: "MST" } },
      { index: 3, field: "type", code: "tax_id_type_unknown", params: expect.any(Object) },
    ]);
    expect(r.warnings).toHaveLength(1);
    expect(r.taxIds).toHaveLength(2);
  });

  it("orders ids for trade documents by the pack", () => {
    const ids = tradeDocumentIds("IN", [{ type: "PAN", value: "AAKCG4821Q" }, { type: "GSTIN", value: gstin("24", "AAKCG4821Q") }]);
    expect(ids.map((i) => i.type)).toEqual(["GSTIN", "PAN"]);
    expect(ids[0].name).toBe("GST identification number");
  });

  it("normalises separators and full-width digits", () => {
    expect(normalizeTaxId(" de-136.695/988 ")).toBe("DE136695988");
    expect(normalizeTaxId("１２３")).toBe("123");
  });

  it("every fixture party's registrations pass its country pack", () => {
    for (const p of partiesSeed().parties) {
      const r = validateTaxIds(p.country, p.tax_ids);
      expect(r.issues, `${p.legal_name}: ${JSON.stringify(r.issues)}`).toEqual([]);
      expect(r.taxIds).toEqual(p.tax_ids);
    }
  });
});

describe("United Kingdom, Brazil and Türkiye", () => {
  it("checks UK VAT and EORI numbers", () => {
    expect(validateTaxId("GB", { type: "VAT", value: "GB 980 7806 84" })).toMatchObject({ ok: true, value: "GB980780684" });
    expect(validateTaxId("GB", { type: "VAT", value: "980780685" })).toMatchObject({ ok: false, code: "tax_id_checksum" });
    expect(validateTaxId("GB", { type: "EORI", value: "GB980780684000" })).toMatchObject({ ok: true, value: "GB980780684000" });
    expect(validateTaxId("GB", { type: "EORI", value: "DE980780684000" })).toMatchObject({ ok: false, code: "tax_id_format" });
  });

  it("checks CNPJ and CPF check digits", () => {
    expect(validateTaxId("BR", { type: "CNPJ", value: "11.222.333/0001-81" })).toMatchObject({ ok: true, value: "11222333000181" });
    expect(validateTaxId("BR", { type: "CNPJ", value: "11.222.333/0001-82" })).toMatchObject({ ok: false, code: "tax_id_checksum" });
    expect(validateTaxId("BR", { type: "CNPJ", value: "11111111111111" })).toMatchObject({ ok: false, code: "tax_id_checksum" });
    expect(validateTaxId("BR", { type: "CPF", value: "123.456.789-09" })).toMatchObject({ ok: true, value: "12345678909" });
    expect(validateTaxId("BR", { type: "CPF", value: "123.456.789-00" })).toMatchObject({ ok: false, code: "tax_id_checksum" });
  });

  it("warns, but keeps, a VKN whose community check digit fails", () => {
    expect(validateTaxId("TR", { type: "VKN", value: "1234567890" })).toMatchObject({ ok: true, value: "1234567890" });
    expect(validateTaxId("TR", { type: "VKN", value: "1234567891" })).toMatchObject({ ok: true, warning: "tax_id_checksum" });
    expect(validateTaxId("TR", { type: "VKN", value: "12345" })).toMatchObject({ ok: false, code: "tax_id_format" });
  });
});
