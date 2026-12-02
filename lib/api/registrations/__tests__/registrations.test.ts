import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import {
  REGISTRATION_TYPES,
  addableTypes,
  checkRegistrationNumber,
  gstinCheckChar,
  iecMatchesGstin,
  luhnValid,
  needsAttention,
  packFor,
  registrationStatus,
  registrationsMock as m,
  validateRegistrationForm,
} from "@/lib/api/registrations";

beforeEach(() => resetSetupMocks());

describe("registration checks", () => {
  it("verifies GSTIN state code and mod-36 check character", () => {
    expect(gstinCheckChar("27AAPFU0939F1Z")).toBe("V");
    expect(luhnValid("27AAPFU0939F1ZV", "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")).toBe(true);
    expect(checkRegistrationNumber("IN", "GSTIN", "27 aaacm1234c 1z4")).toEqual({ ok: true, value: "27AAACM1234C1Z4" });
    expect(checkRegistrationNumber("IN", "GSTIN", "27AAACM1234C1Z5")).toMatchObject({ ok: false, code: "checksum" });
    expect(checkRegistrationNumber("IN", "GSTIN", "99AAACM1234C1Z4")).toMatchObject({ ok: false, code: "prefix" });
  });
  it("accepts PAN-form and legacy IECs, and cross-checks with GSTIN", () => {
    expect(checkRegistrationNumber("IN", "IEC", "AAACM1234C").ok).toBe(true);
    expect(checkRegistrationNumber("IN", "IEC", "0123456789").ok).toBe(true);
    expect(checkRegistrationNumber("IN", "IEC", "AAAXM1234C").ok).toBe(false);
    expect(iecMatchesGstin("AAACM1234C", "27AAACM1234C1Z4")).toBe(true);
    expect(iecMatchesGstin("AAACM9999C", "27AAACM1234C1Z4")).toBe(false);
  });
  it("checks other packs and falls back to free text", () => {
    expect(checkRegistrationNumber("US", "EIN", "12-3456789")).toEqual({ ok: true, value: "123456789" });
    expect(checkRegistrationNumber("AE", "TRN", "١٠٠١٢٣٤٥٦٧٠٠٠٠٣").ok).toBe(true);
    expect(checkRegistrationNumber("KE", "PIN", "P051234567X").ok).toBe(true);
    expect(checkRegistrationNumber("DE", "EORI", "DE123456789012345").ok).toBe(true);
    expect(packFor("fr")).toBe("EU");
    expect(packFor("BR")).toBe("_global");
    expect(checkRegistrationNumber("BR", "OTHER", "  CNPJ  12.345 ")).toEqual({ ok: true, value: "CNPJ 12.345" });
  });
  it("derives status like the server", () => {
    const today = "2026-12-02";
    expect(registrationStatus(null, "2026-12-20", today)).toEqual({ status: "expiring", days: 18 });
    expect(registrationStatus(null, "2026-11-30", today)).toEqual({ status: "expired", days: -2 });
    expect(registrationStatus("2027-01-01", "2028-01-01", today).status).toBe("not_yet_valid");
    expect(registrationStatus(null, null, today)).toEqual({ status: "active", days: null });
  });
  it("validates the form and lists addable types", async () => {
    const lut = REGISTRATION_TYPES.IN.find((t) => t.code === "LUT")!;
    expect(validateRegistrationForm({ type_code: "LUT", number: "AD2704250123456" }, lut, "IN").valid_to).toMatch(/expires/);
    expect(validateRegistrationForm({ type_code: "LUT", number: "AD2704250123456", valid_from: "2027-01-01", valid_to: "2026-01-01" }, lut, "IN").valid_to).toMatch(/before the start/);
    const held = (await m.list()).items;
    const addable = addableTypes(REGISTRATION_TYPES.IN, held).map((t) => t.code);
    expect(addable).toContain("AD_CODE");
    expect(addable).not.toContain("GSTIN");
    expect(needsAttention(held).map((r) => r.type_code)).toEqual(["AEO", "LUT"]);
  });
});

describe("registrations mock adapter", () => {
  it("serves pack types for the home country and others", async () => {
    expect((await m.types()).pack).toBe("IN");
    expect((await m.types("fr")).types.map((t) => t.code)).toEqual(["VAT", "EORI", "OTHER"]);
  });
  it("filters by expiry window", async () => {
    const soon = (await m.list({ expiring_within_days: 30 })).items.map((r) => r.type_code);
    expect(soon).toEqual(expect.arrayContaining(["LUT", "AEO"]));
    expect(soon).not.toContain("RCMC");
  });
  it("creates with normalised number and type defaults", async () => {
    const r = await m.create({ type_code: "pan", number: "aaacm1234c" });
    expect(r).toMatchObject({ number: "AAACM1234C", country: "IN", print_on_documents: false, status: "active" });
  });
  it("enforces the pack rules", async () => {
    expect((await fails(m.create({ type_code: "GSTIN", number: "27AAACM1234C1Z5" }))).fieldErrors.number).toMatch(/check character/);
    expect((await fails(m.create({ type_code: "IEC", number: "AAACM5678C" }))).code).toBe("registration_single");
    expect((await fails(m.create({ type_code: "AD_CODE", number: "05100050000017" }))).code).toBe("registration_duplicate");
    expect((await fails(m.create({ type_code: "LUT", number: "AD2704250999999" }))).code).toBe("registration_expiry_required");
    expect((await fails(m.create({ type_code: "SSN", number: "1" }))).code).toBe("registration_type_unknown");
    setMockActor({ role: "operations" });
    expect((await fails(m.create({ type_code: "PAN", number: "AAACM1234C" }))).status).toBe(403);
  });
  it("renews an expiring LUT with a version check", async () => {
    const lut = (await m.list({ type_code: "LUT" })).items[0];
    expect(lut.status).toBe("expiring");
    const renewed = await m.update(lut.id, { number: "AD2704260654321", valid_to: "2099-03-31" }, etagOf(lut));
    expect(renewed.status).toBe("active");
    expect((await fails(m.update(lut.id, { notes: "x" }, etagOf(lut)))).status).toBe(412);
    expect((await fails(m.update(lut.id, { valid_to: null }, etagOf(renewed)))).code).toBe("registration_expiry_required");
  });
  it("archives and frees a single-type slot", async () => {
    const iec = (await m.list({ type_code: "IEC" })).items[0];
    await m.archive(iec.id, etagOf(iec));
    const again = await m.create({ type_code: "IEC", number: "0123456789" });
    expect(again.number).toBe("0123456789");
  });
});
