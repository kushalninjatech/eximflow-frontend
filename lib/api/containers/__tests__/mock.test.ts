import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { shipmentContext } from "@/lib/api/shipment-ops/context";
import { resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";
import { containersApi } from "../index";

const S = SHIPMENT_IDS;

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("containers mock", () => {
  it("lists live containers with contents and current VGM", async () => {
    const list = await containersApi.list(S.s0418);
    expect(list).toHaveLength(2);
    expect(list[0].contents).toHaveLength(1);
    expect(list[0].vgm_declaration?.method).toBe("method_1");
    expect(list[1].vgm_declaration).toBeNull();
  });

  it("normalises and checks the ISO 6346 number (422 with the expected digit)", async () => {
    const ok = await containersApi.create(S.s0433, { container_number: "csqu 305438-3", size_type: "40hc", tare_weight: "3900", weight_unit: "KGM" });
    expect(ok.data).toMatchObject({ container_number: "CSQU3054383", size_type: "45G1", is_reefer: false });
    const bad = await apiError(containersApi.create(S.s0433, { container_number: "CSQU3054384" }));
    expect(bad.kind).toBe("validation");
    expect(bad.fieldErrors.container_number).toMatch(/should be 3, not 4/);
    expect((await apiError(containersApi.create(S.s0433, { size_type: "99Z9" }))).fieldErrors.size_type).toMatch(/not recognised/);
  });

  it("one number per shipment (409 container_exists)", async () => {
    const [c] = await containersApi.list(S.s0418);
    expect((await apiError(containersApi.create(S.s0418, { container_number: c.container_number }))).code).toBe("container_exists");
  });

  it("refuses cargo beyond the line and applies nothing (409 over_allocated)", async () => {
    const s = shipmentContext(S.s0433);
    const c = (await containersApi.create(S.s0433, { container_number: "CSQU3054383", size_type: "45G1" })).data;
    const line = s.lines[0];
    await containersApi.addContent(S.s0433, c.id, { shipment_line_id: line.id, packages_count: 300, gross_weight: "7950", net_weight: "7500", weight_unit: "KGM" });
    const err = await apiError(containersApi.addContent(S.s0433, c.id, { shipment_line_id: line.id, packages_count: 61 }));
    expect(err).toMatchObject({ status: 409, code: "over_allocated" });
    expect(err.problem.details).toMatchObject({ line_no: 1, what: "packages", available: "360", allocated: "361" });
    const [after] = await containersApi.list(S.s0433);
    expect(after.contents).toHaveLength(1);
  });

  it("content checks: weight unit, gross ≥ net, unknown line", async () => {
    const [c] = await containersApi.list(S.s0418);
    const lineId = shipmentContext(S.s0418).lines[0].id;
    expect((await apiError(containersApi.addContent(S.s0418, c.id, { shipment_line_id: lineId, packages_count: 0, gross_weight: "10" }))).fieldErrors.weight_unit).toBeTruthy();
    expect((await apiError(containersApi.addContent(S.s0418, c.id, { shipment_line_id: lineId, packages_count: 0, gross_weight: "1", net_weight: "2", weight_unit: "KGM" }))).fieldErrors.gross_weight).toBeTruthy();
    expect((await apiError(containersApi.addContent(S.s0418, c.id, { shipment_line_id: "x", packages_count: 1 }))).kind).toBe("not_found");
  });

  it("moves cargo between containers and removes it", async () => {
    const [a, b] = await containersApi.list(S.s0418);
    const content = a.contents![0];
    const moved = await containersApi.updateContent(S.s0418, a.id, content.id, { container_id: b.id });
    expect(moved.data.id).toBe(b.id);
    expect(moved.data.contents).toHaveLength(2);
    await containersApi.removeContent(S.s0418, b.id, content.id);
    const list = await containersApi.list(S.s0418);
    expect(list[0].contents).toHaveLength(0);
    expect(list[1].contents).toHaveLength(1);
  });

  it("archive is refused while the container holds cargo, packages or a sent VGM (409 has_dependents)", async () => {
    const [c] = await containersApi.list(S.s0415);
    const err = await apiError(containersApi.archive(S.s0415, c.id));
    expect(err.kind).toBe("has_dependents");
    expect(err.dependents.map((d) => d.subject_type)).toEqual(["container_content", "packing_list_package", "vgm_declaration"]);
  });

  it("an empty container archives; then it refuses edits (409 subject_archived)", async () => {
    const c = (await containersApi.create(S.s0433, { size_type: "22G1" })).data;
    await containersApi.archive(S.s0433, c.id);
    expect(await containersApi.list(S.s0433)).toHaveLength(0);
    expect((await apiError(containersApi.update(S.s0433, c.id, { seal_numbers: ["S1"] }))).kind).toBe("archived");
  });

  it("validates seals and reefer temperature", async () => {
    const tooMany = Array.from({ length: 11 }, (_, i) => `S${i}`);
    expect((await apiError(containersApi.create(S.s0433, { seal_numbers: tooMany }))).fieldErrors.seal_numbers).toBeTruthy();
    expect((await apiError(containersApi.create(S.s0433, { is_reefer: true, reefer_temp_c: "-90" }))).fieldErrors.reefer_temp_c).toBeTruthy();
  });
});
