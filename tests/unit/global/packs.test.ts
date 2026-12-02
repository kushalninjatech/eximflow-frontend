import { afterEach, describe, expect, it } from "vitest";
import { callOp } from "@/lib/api/core/ops";
import "@/lib/api/me";
import { mockPackDetails, mockRegistrationTypes, mockHomePack } from "@/lib/api/me/packs-fixtures";
import { packIncentives, packRequiredDocuments, packTerm, registrationFields, taxIdFields } from "@/lib/packs";
import { KNOWN_FORMATS } from "@/components/patterns/form/pack-form";
import { declarationTypes } from "@/lib/api/customs/packs";
import { taxIdTypesFor } from "@/lib/api/parties/logic";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetMockGates } from "@/lib/api/me/mock";

/** Global from day 1: the ten markets the product must describe without code changes. */
const MARKETS: [country: string, pack: string][] = [
  ["IN", "IN"],
  ["US", "US"],
  ["DE", "EU"],
  ["GB", "GB"],
  ["AE", "AE"],
  ["BR", "BR"],
  ["CN", "CN"],
  ["VN", "VN"],
  ["KE", "KE"],
  ["TR", "TR"],
];

afterEach(() => {
  setCurrentDemo(null);
  resetMockGates();
});

describe("country packs for ten markets", () => {
  const packs = mockPackDetails([], "IN");

  it.each(MARKETS)("%s has tax ids, registrations, declarations, incentives and required documents", (country, code) => {
    const pack = packs.find((p) => p.code === code)!;
    expect(pack, code).toBeTruthy();
    expect(pack.tax_ids.length).toBeGreaterThan(0);
    expect(pack.declarations.length).toBeGreaterThan(0);
    expect(packIncentives(pack).length).toBeGreaterThan(0);
    expect(pack.fiscal_year_start_month).toBeGreaterThanOrEqual(1);
    const regs = mockRegistrationTypes(country);
    expect(regs.length).toBeGreaterThan(1);
    expect(registrationFields(regs).length).toBeGreaterThanOrEqual(regs.length);
    expect(taxIdFields(pack).length).toBe(pack.tax_ids.length);
    for (const dir of ["export", "import"] as const) {
      const docs = packRequiredDocuments(country, dir);
      expect(docs.map((d) => d.code)).toEqual(expect.arrayContaining(["CI", "PL", dir === "export" ? "EXPORT_DECL" : "IMPORT_DECL"]));
    }
    expect(declarationTypes(country).some((d) => d.direction === "export")).toBe(true);
    expect(taxIdTypesFor(country).length).toBeGreaterThan(0);
  });

  it("names declarations the pack's way, and neutrally elsewhere", () => {
    expect(packRequiredDocuments("IN", "export").find((d) => d.code === "EXPORT_DECL")?.name).toBe("Shipping bill");
    expect(packRequiredDocuments("US", "export").find((d) => d.code === "EXPORT_DECL")?.name).toMatch(/EEI/);
    expect(packRequiredDocuments("FR", "export").find((d) => d.code === "EXPORT_DECL")?.name).toMatch(/MRN/);
    expect(packRequiredDocuments("AR", "export").find((d) => d.code === "EXPORT_DECL")?.name).toBe("Export declaration");
    expect(packTerm("TR", "taxId")).toBe("VKN");
    expect(packTerm(null, "exportDeclaration")).toBe("Export declaration");
  });

  it("knows the format of every registration and tax id it asks for", () => {
    const missing = MARKETS.flatMap(([c]) => mockRegistrationTypes(c).filter((r) => ["VAT", "EORI", "EIN", "GSTIN", "TRN", "PIN", "MST", "USCC", "CNPJ", "VKN"].includes(r.code)).map((r) => r.code)).filter((code) => !KNOWN_FORMATS[code]);
    expect(missing).toEqual([]);
  });

  it("follows the signed-in workspace's home pack", async () => {
    setCurrentDemo("demo_owner");
    expect(mockHomePack()).toBe("IN");
    expect((await callOp("list_country_packs", undefined)).home).toBe("IN");
    setCurrentDemo("demo_owner", "org_demo_nordhafen");
    expect(mockHomePack()).toBe("EU");
    const list = await callOp("list_country_packs", undefined);
    expect(list.home).toBe("EU");
    expect(list.enabled).toContain("GB");
  });
});
