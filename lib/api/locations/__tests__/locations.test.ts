import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { fixtureId, resetSetupMocks } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { gstinStateMismatch, locationsMock as m, validateLocationForm } from "@/lib/api/locations";

beforeEach(() => resetSetupMocks());

describe("locations", () => {
  it("checks GSTIN state against the site", () => {
    expect(gstinStateMismatch("27AAACM1234C1Z4", "Maharashtra")).toBeNull();
    expect(gstinStateMismatch("27AAACM1234C1Z4", "Gujarat")).toMatch(/registered in Maharashtra/);
    expect(validateLocationForm({ name: "Plant", address: { line1: "x", city: "Surat", region: "Gujarat", country: "IN" }, tax_id_type: "GSTIN", tax_id: "27AAACM1234C1Z4" }).tax_id).toMatch(/Maharashtra/);
    expect(validateLocationForm({ name: "W", address: { line1: "x", city: "y", country: "KE" }, default_port: "mombasa" }).default_port).toMatch(/LOCODE/);
  });
  it("keeps one registered office and protects sites in use", async () => {
    const created = await m.create({ kind: "office", name: "Nairobi liaison office", address: { line1: "Westlands Rd 5", city: "Nairobi", country: "ke" }, is_registered_office: true });
    const list = (await m.list()).items;
    expect(list.filter((l) => l.is_registered_office).map((l) => l.id)).toEqual([created.id]);
    expect((await fails(m.archive(created.id, etagOf(created)))).code).toBe("registered_office");
    const plant = list.find((l) => l.id === fixtureId(44, 2))!;
    expect((await fails(m.archive(plant.id, etagOf(plant)))).kind).toBe("has_dependents");
    const hamburg = list.find((l) => l.id === fixtureId(44, 4))!;
    await m.archive(hamburg.id, etagOf(hamburg));
    expect((await m.list()).items).toHaveLength(4);
  });
});
