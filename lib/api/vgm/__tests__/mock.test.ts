import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { cutoffsRead, resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";
import { containersApi } from "@/lib/api/containers";
import { vgmApi } from "../index";

const S = SHIPMENT_IDS;
const signatory = { name: "Priya Kulkarni", position: "Logistics manager" };

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("VGM mock", () => {
  it("method 2 adds the marked tare and the packed gross, drafts the VGM document with its approval", async () => {
    const [, c2] = await containersApi.list(S.s0418);
    const r = await vgmApi.declare(S.s0418, c2.id, { method: "method_2", mass_unit: "KGM", packing_mass: "120", method_approval_reference: "M2-CERT-1", signatory });
    expect(r.data.declaration).toMatchObject({ method: "method_2", verified_gross_mass: "10150.0000", tare_mass: "2230.0000", cargo_mass: "7800.0000", is_current: true });
    expect(r.data.approval_id).toBeTruthy();
    expect(r.data.document_id).toBeTruthy();
    const after = (await containersApi.list(S.s0418))[1];
    expect(after).toMatchObject({ vgm_method: "method_2", vgm_weight: "10150.0000", cargo_weight: "7920.0000" });
    expect(after.vgm_declaration?.id).toBe(r.data.declaration.id);
  });

  it("method 1 reports the difference and supersedes the previous declaration", async () => {
    const [c1] = await containersApi.list(S.s0418);
    const previous = c1.vgm_declaration!;
    const r = await vgmApi.declare(S.s0418, c1.id, { method: "method_1", mass_unit: "KGM", verified_gross_mass: "10070", signatory });
    expect(r.data).toMatchObject({ expected_gross_mass: "10030.0000", difference: "40.0000" });
    expect(r.data.declaration.doc_number).toBe(previous.doc_number);
    const [after] = await containersApi.list(S.s0418);
    expect(after.vgm_declaration?.id).not.toBe(previous.id);
  });

  it("declared in pounds, recorded on the container in its unit", async () => {
    const [, c2] = await containersApi.list(S.s0418);
    await vgmApi.declare(S.s0418, c2.id, { method: "method_1", mass_unit: "LBR", verified_gross_mass: "22000", signatory });
    expect((await containersApi.list(S.s0418))[1].vgm_weight).toBe("9979.0321");
  });

  it("refusals: schema (422), unnumbered (409), computation codes (422), future times (400)", async () => {
    const [c1] = await containersApi.list(S.s0418);
    expect((await apiError(vgmApi.declare(S.s0418, c1.id, { method: "method_1", signatory }))).fieldErrors.verified_gross_mass).toBeTruthy();
    expect((await apiError(vgmApi.declare(S.s0418, c1.id, { method: "method_1", verified_gross_mass: "40000", max_gross_mass: "30480", signatory }))).code).toBe("vgm_exceeds_max_gross");
    expect((await apiError(vgmApi.declare(S.s0418, c1.id, { method: "method_1", verified_gross_mass: "100", signatory }))).code).toBe("vgm_not_above_tare");
    expect((await apiError(vgmApi.declare(S.s0418, c1.id, { method: "method_1", verified_gross_mass: "10050", signatory, weighed_at: new Date(Date.now() + 5 * 3_600_000).toISOString() }))).status).toBe(400);
    const blank = (await containersApi.create(S.s0433, { size_type: "22G1" })).data;
    expect((await apiError(vgmApi.declare(S.s0433, blank.id, { method: "method_1", verified_gross_mass: "10000", signatory }))).code).toBe("container_number_required");
  });

  it("every container's VGM sent: the VGM cut-off is done", async () => {
    const submitted_at = new Date().toISOString();
    const [c1, c2] = await containersApi.list(S.s0418);
    await vgmApi.declare(S.s0418, c1.id, { method: "method_1", verified_gross_mass: "10050", signatory, submitted_at });
    expect(cutoffsRead(S.s0418).find((c) => c.kind === "vgm")?.done).toBe(false);
    await vgmApi.declare(S.s0418, c2.id, { method: "method_1", verified_gross_mass: "10040", signatory, submitted_at });
    expect(cutoffsRead(S.s0418).find((c) => c.kind === "vgm")?.done).toBe(true);
  });
});
