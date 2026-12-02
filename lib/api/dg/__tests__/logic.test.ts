import { beforeEach, describe, expect, it } from "vitest";
import { containersRead, opsOf, resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { shipmentContext } from "@/lib/api/shipment-ops/context";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { applyDgWrite, buildDgLines, dgDescription, grossByClass, hasDangerousGoods, isEms, mergeDgLines, normalizeUnNumber, packingGroupApplies, validateDgDeclaration, validateDgLine } from "../logic";
import type { DgDeclaration, DgDeclarationLine } from "../types";

beforeEach(() => resetShipmentOps());

const lineOf = (over: Partial<DgDeclarationLine> = {}): DgDeclarationLine => ({
  line_id: "l1",
  line_no: 1,
  product_id: "p1",
  un_number: "1173",
  proper_shipping_name: "ETHYL ACETATE",
  technical_name: null,
  imdg_class: "3",
  subsidiary_risks: [],
  packing_group: "II",
  flash_point_c: "-4",
  ems: "F-E, S-D",
  marine_pollutant: false,
  limited_quantity: false,
  packages_count: 80,
  package_type: "DR",
  net_quantity: "14400.0000",
  net_quantity_unit: "KGM",
  gross_weight_kg: "15600.0000",
  container_ids: ["c1"],
  ...over,
});

describe("DG lines from product data (SHP-20)", () => {
  it("builds one line per DG cargo line with the containers holding it", () => {
    const s = shipmentContext(SHIPMENT_IDS.s0418);
    const lines = buildDgLines(s, containersRead(opsOf(s.id)));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ un_number: "1173", imdg_class: "3", packing_group: "II", packages_count: 80, gross_weight_kg: "15600.0000" });
    expect(lines[0].container_ids).toHaveLength(2);
    expect(hasDangerousGoods(s)).toBe(true);
    expect(hasDangerousGoods(shipmentContext(SHIPMENT_IDS.s0402))).toBe(false);
  });

  it("keeps what the person entered when the lines are re-read", () => {
    const merged = mergeDgLines([lineOf({ net_quantity: "1" })], [lineOf({ technical_name: "x", limited_quantity: true, net_quantity: "2" })]);
    expect(merged[0]).toMatchObject({ technical_name: "x", limited_quantity: true, net_quantity: "2" });
  });
});

describe("IMDG checks", () => {
  it("UN numbers, classes, EmS and packing groups", () => {
    expect(normalizeUnNumber("UN 1173")).toBe("1173");
    expect(normalizeUnNumber("117")).toBeNull();
    expect(isEms("F-E, S-D")).toBe(true);
    expect(isEms("F-Z, S-D")).toBe(false);
    expect(packingGroupApplies("2.1")).toBe(false);
    expect(packingGroupApplies("6.1")).toBe(true);
    expect(packingGroupApplies("6.2")).toBe(false);
  });

  it("line issues", () => {
    expect(validateDgLine(lineOf())).toEqual([]);
    expect(validateDgLine(lineOf({ flash_point_c: null, packing_group: null }))).toEqual(["packing_group_required", "flash_point_required"]);
    expect(validateDgLine(lineOf({ imdg_class: "2.1", packing_group: "II", flash_point_c: null }))).toEqual(["packing_group_not_applicable"]);
    expect(validateDgLine(lineOf({ proper_shipping_name: "FLAMMABLE LIQUID, N.O.S." }))).toEqual(["nos_technical_name"]);
    expect(validateDgLine(lineOf({ container_ids: [] }), { fcl: true })).toEqual(["no_container"]);
  });

  it("declaration issues", () => {
    const d = { lines: [lineOf()], emergency_contact_name: null, emergency_contact_phone: null, signatory_name: "", place_of_signing: null } as Pick<DgDeclaration, "lines" | "emergency_contact_name" | "emergency_contact_phone" | "signatory_name" | "place_of_signing">;
    expect(validateDgDeclaration(d).map((i) => i.code)).toEqual(["emergency_contact_required", "signatory_required", "place_required"]);
    expect(validateDgDeclaration({ ...d, lines: [] }).map((i) => i.code)).toContain("no_dg_lines");
  });
});

describe("description and summary", () => {
  it("prints the IMDG dangerous goods description in order", () => {
    expect(dgDescription(lineOf())).toBe("UN 1173, ETHYL ACETATE, 3, PG II, (-4 °C c.c.)");
    expect(dgDescription(lineOf({ proper_shipping_name: "FLAMMABLE LIQUID, N.O.S.", technical_name: "ethanol", subsidiary_risks: ["6.1"], marine_pollutant: true }))).toBe("UN 1173, FLAMMABLE LIQUID, N.O.S. (ethanol), 3 (6.1), PG II, (-4 °C c.c.), MARINE POLLUTANT");
  });

  it("applies writes and sums gross by class", () => {
    const d = applyDgWrite({ lines: [lineOf()], emergency_contact_name: null } as DgDeclaration, { emergency_contact_name: "Priya", lines: [{ line_id: "l1", technical_name: null, limited_quantity: true, net_quantity: "1", net_quantity_unit: "LTR" }] });
    expect(d.emergency_contact_name).toBe("Priya");
    expect(d.lines[0]).toMatchObject({ limited_quantity: true, net_quantity_unit: "LTR" });
    expect(grossByClass([lineOf(), lineOf({ line_id: "l2", gross_weight_kg: "400" })])).toEqual([{ imdg_class: "3", gross_kg: "16000.0000" }]);
  });
});
