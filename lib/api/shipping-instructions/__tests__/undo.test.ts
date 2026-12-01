import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { callOp } from "@/lib/api/core/ops";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { mockShippingInstructionsApi, registerShippingInstructionsMocks, resetSiMock } from "@/lib/api/shipping-instructions";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";

const S = SHIPMENT_IDS;

beforeEach(() => {
  resetShipmentOps();
  resetSiMock();
  setApiMode("mock");
  registerShippingInstructionsMocks();
});
afterEach(() => setApiMode(null));

describe("SI send undo and master values", () => {
  it("undoes a queued send inside the window: the message goes, the SI is drafted again", async () => {
    await mockShippingInstructionsApi.draft(S.s0421);
    const msg = await mockShippingInstructionsApi.send(S.s0421, { channel: "email", confirm_first_contact: true });
    expect((await mockShippingInstructionsApi.get(S.s0421)).status).toBe("sent");
    const undone = await callOp("undo", { path: { outbox_item_id: msg.outbox_item_id } });
    expect((undone as { status: string }).status).toBe("cancelled");
    const si = await mockShippingInstructionsApi.get(S.s0421);
    expect(si.status).toBe("drafted");
    expect(si.sent_message_id).toBeNull();
    const again = await apiError(callOp("undo", { path: { outbox_item_id: msg.outbox_item_id } }));
    expect(again.status).toBe(404);
  });

  it("says what master data pre-fills for each edited field", async () => {
    const before = await mockShippingInstructionsApi.get(S.s0418);
    const saved = await mockShippingInstructionsApi.save(S.s0418, { special_instructions: "Stow away from heat.", consignee: "Someone else" }, {});
    expect(saved.data.edited_fields).toEqual(expect.arrayContaining(["consignee", "special_instructions"]));
    expect(saved.data.master_values?.consignee).toBe(before.consignee);
    const reset = await mockShippingInstructionsApi.save(S.s0418, { consignee: before.consignee }, {});
    expect(reset.data.edited_fields).not.toContain("consignee");
  });
});
