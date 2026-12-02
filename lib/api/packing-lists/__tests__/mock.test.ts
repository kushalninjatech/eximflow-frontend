import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { shipmentContext } from "@/lib/api/shipment-ops/context";
import { resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";
import { containersApi, withCheckDigit } from "@/lib/api/containers";
import { packingListsApi, rowsFromSuggestion, toWrite } from "../index";

const S = SHIPMENT_IDS;

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("packing list mock", () => {
  it("serves a consistent draft with totals, checks and suggestions", async () => {
    const pl = await packingListsApi.get(S.s0418);
    expect(pl).toMatchObject({ exists: true, status: "draft", can_finalize: true, checks: [] });
    expect(pl.computed).toEqual({ packages: 80, net_weight_kg: "14400.0000", gross_weight_kg: "15600.0000", volume_m3: "17.6000" });
    expect(pl.packages[0]).toMatchObject({ seq: 1, line_no: 1, package_count: 40, container_number: withCheckDigit("HLXU234011") });
    expect(pl.suggestions).toHaveLength(1);
  });

  it("before the first save: exists false, finalize is a 404", async () => {
    const pl = await packingListsApi.get(S.s0433);
    expect(pl).toMatchObject({ exists: false, packages: [], can_finalize: false });
    expect(pl.checks.map((c) => c.code)).toEqual(["no_packages"]);
    expect((await apiError(packingListsApi.finalize(S.s0433))).kind).toBe("not_found");
  });

  it("finalize drafts the PL document; a final list changes only with a reason and goes back to draft", async () => {
    const r = await packingListsApi.finalize(S.s0418);
    expect(r.data.packing_list).toMatchObject({ status: "final", revision: 1 });
    expect(r.data.approval_id).toBeTruthy();
    expect((await apiError(packingListsApi.finalize(S.s0418))).code).toBe("packing_list_final");
    const write = toWrite(r.data.packing_list);
    expect((await apiError(packingListsApi.save(S.s0418, write))).code).toBe("packing_list_final");
    const saved = await packingListsApi.save(S.s0418, { ...write, revision_reason: "Buyer asked for batch numbers on each drum" });
    expect(saved.data).toMatchObject({ status: "draft", revision_reason: "Buyer asked for batch numbers on each drum", revision: 1 });
  });

  it("an inconsistent list can be saved but not finalized (409 with the blocking checks)", async () => {
    const pl = await packingListsApi.get(S.s0418);
    const write = toWrite(pl);
    write.packages[1] = { ...write.packages[1], package_to: 70 };
    const saved = await packingListsApi.save(S.s0418, write);
    expect(saved.data.can_finalize).toBe(false);
    const err = await apiError(packingListsApi.finalize(S.s0418));
    expect(err.code).toBe("packing_list_inconsistent");
    expect((err.problem.details?.checks as { code: string }[]).map((c) => c.code)).toEqual(expect.arrayContaining(["line_packages_mismatch", "container_contents_mismatch"]));
  });

  it("validators: overlap, row rules and override reason (422); foreign lines and containers (422 codes)", async () => {
    const write = toWrite(await packingListsApi.get(S.s0418));
    expect((await apiError(packingListsApi.save(S.s0418, { ...write, packages: [write.packages[0], { ...write.packages[1], package_from: 40 }] }))).fieldErrors.packages).toMatch(/overlap/);
    expect((await apiError(packingListsApi.save(S.s0418, { ...write, packages: [{ ...write.packages[0], weight_unit: null }] }))).fieldErrors["packages.0.weight_unit"]).toBeTruthy();
    expect((await apiError(packingListsApi.save(S.s0418, { ...write, total_gross_weight_kg: "15700" }))).fieldErrors.override_reason).toBeTruthy();
    expect((await apiError(packingListsApi.save(S.s0418, { ...write, packages: [{ ...write.packages[0], shipment_line_id: "nope" }] }))).code).toBe("line_not_found");
    expect((await apiError(packingListsApi.save(S.s0418, { ...write, packages: [{ ...write.packages[0], container_id: "nope" }] }))).code).toBe("container_not_found");
  });

  it("declared totals are kept with the reason and flagged", async () => {
    const write = toWrite(await packingListsApi.get(S.s0418));
    const saved = await packingListsApi.save(S.s0418, { ...write, total_gross_weight_kg: "15650", override_reason: "Weighbridge ticket WB-118734" });
    expect(saved.data.declared.gross_weight_kg).toBe("15650.0000");
    expect(saved.data.checks.map((c) => c.code)).toEqual(["total_overridden"]);
    expect(saved.data.can_finalize).toBe(true);
  });

  it("builds a list from the product-packing suggestion and the containers it's allocated to", async () => {
    const s = shipmentContext(S.s0433);
    const c = (await containersApi.create(S.s0433, { container_number: "CSQU3054383", size_type: "45G1" })).data;
    for (const line of s.lines) await containersApi.addContent(S.s0433, c.id, { shipment_line_id: line.id, packages_count: line.packages_count! });
    const pl = await packingListsApi.get(S.s0433);
    let next = 1;
    const packages = pl.suggestions!.flatMap((sug) => {
      const rows = rowsFromSuggestion(sug, next, c.id);
      next += sug.packages;
      return rows;
    });
    const saved = await packingListsApi.save(S.s0433, { packages: packages.map((r) => ({ ...r })) });
    expect(saved.data.computed.packages).toBe(600);
    expect(saved.data.packages[0]).toMatchObject({ package_type: "CT", quantity_per_package: "25", net_weight_per_package: "25", gross_weight_per_package: "26.5" });
    expect(saved.data.can_finalize).toBe(true);
    expect((await packingListsApi.finalize(S.s0433)).data.packing_list.status).toBe("final");
  });
});
