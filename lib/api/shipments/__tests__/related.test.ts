import { beforeEach, describe, expect, it } from "vitest";
import { complianceTab, customsStatus, documentsByOrigin, marginInBase, moneyTab, resetShipmentsMock, shipmentsApi } from "..";
import { shipmentId } from "../mock/ids";
import type { ShipmentCost } from "../types";

beforeEach(() => resetShipmentsMock());

const cost = (category: ShipmentCost["category"], costed: [string, string] | null, actual: [string, string] | null, fx: string | null): ShipmentCost => ({
  id: category,
  category,
  description: category,
  costed: costed && { amount: costed[0], currency: costed[1] },
  actual: actual && { amount: actual[0], currency: actual[1] },
  fx_rate: fx,
  party_name: null,
  source_ref: null,
});

describe("money tab", () => {
  it("totals invoices per currency and lists the overdue ones", async () => {
    const inv = (await shipmentsApi.invoices(shipmentId(12))).items;
    const vm = moneyTab(inv);
    expect(vm.visible).toBe(true);
    expect(vm.overdue).toHaveLength(1);
    expect(vm.outstanding[0].currency).toBe("USD");
  });

  it("works out the margin in the base currency only when every amount has a rate", () => {
    const costs = [cost("freight", ["1850.00", "USD"], ["1985.00", "USD"], "83.33"), cost("origin_charges", ["18500.00", "INR"], ["19240.00", "INR"], null)];
    // 10,000 USD × 83.33 = 833,300 − 1,850 × 83.33 (154,160.50) − 18,500 = 660,639.50
    expect(marginInBase({ amount: "10000.00", currency: "USD", rate: "83.33" }, costs, "INR", "costed")).toBe("660639.50");
    expect(marginInBase({ amount: "10000.00", currency: "USD", rate: "83.33" }, costs, "INR", "actual")).toBe("648649.95");
    expect(marginInBase({ amount: "10000.00", currency: "USD", rate: null }, costs, "INR", "costed")).toBeNull();
    expect(marginInBase({ amount: "10000.00", currency: "USD", rate: "83.33" }, [cost("insurance", ["10", "GBP"], null, null)], "INR", "costed")).toBeNull();
  });
});

describe("compliance, customs and documents tabs", () => {
  it("summarises realisation and incentive claims", async () => {
    const id = shipmentId(11);
    const vm = complianceTab((await shipmentsApi.realisations(id)).items, (await shipmentsApi.incentives(id)).items);
    expect(vm.realisation).toMatchObject({ open: 1, complete: 0, deadlinePassed: false });
    expect(vm.realisation.nextDeadline).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(vm.incentives.open).toBe(1);
  });

  it("knows whether customs cleared, and splits documents by origin", async () => {
    expect(customsStatus((await shipmentsApi.customsDeclarations(shipmentId(6))).items)).toMatchObject({ filed: true, cleared: false });
    expect(customsStatus((await shipmentsApi.customsDeclarations(shipmentId(1))).items).cleared).toBe(true);
    expect(customsStatus([]).latest).toBeNull();
    const docs = documentsByOrigin((await shipmentsApi.documents(shipmentId(1))).items);
    expect(docs.generated.some((d) => d.document_type_code === "CI")).toBe(true);
    expect(docs.received.some((d) => d.document_type_code === "BL")).toBe(true);
  });
});
