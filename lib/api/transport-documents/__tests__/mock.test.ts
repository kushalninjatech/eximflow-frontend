import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { SHIPMENT_IDS, PARTIES } from "@/lib/api/shipment-ops/fixtures";
import { resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";
import { transportDocumentsApi } from "../index";

const S = SHIPMENT_IDS;
const today = new Date().toISOString().slice(0, 10);

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("transport documents mock", () => {
  it("draft → approved → issued → released, one step at a time", async () => {
    const [bl] = await transportDocumentsApi.list(S.s0415);
    expect(bl).toMatchObject({ status: "draft", status_label: "Draft received", document_type_name: "Bill of lading" });
    expect((await apiError(transportDocumentsApi.issue(S.s0415, bl.id, { issue_date: today }))).code).toBe("illegal_transition");
    const approved = await transportDocumentsApi.approveDraft(S.s0415, bl.id);
    expect(approved.data.status).toBe("draft_approved");
    expect(approved.data.draft_approved_by).toBeTruthy();
    const issued = await transportDocumentsApi.issue(S.s0415, bl.id, { issue_date: today, on_board_date: today, place_of_issue: "Nhava Sheva", originals_count: 3 });
    expect(issued.data).toMatchObject({ status: "issued", issue_date: today, place_of_issue: "Nhava Sheva" });
    const released = await transportDocumentsApi.release(S.s0415, bl.id, { method: "bank_presentation", reference: "NBH-COLL-4471", released_to_id: PARTIES.nordbank.id });
    expect(released.data).toMatchObject({ status: "released", release_method: "bank_presentation" });
    expect((await apiError(transportDocumentsApi.release(S.s0415, bl.id, { method: "telex_release" }))).code).toBe("illegal_transition");
  });

  it("an approved draft goes back to draft when a printed field changes, not for notes", async () => {
    const [bl] = await transportDocumentsApi.list(S.s0415);
    await transportDocumentsApi.approveDraft(S.s0415, bl.id);
    expect((await transportDocumentsApi.update(S.s0415, bl.id, { notes: "Checked against the LC" })).data.status).toBe("draft_approved");
    expect((await transportDocumentsApi.update(S.s0415, bl.id, { originals_count: 2 })).data).toMatchObject({ status: "draft", draft_approved_at: null });
  });

  it("issued documents change only notes and the issued copy", async () => {
    const [bl] = await transportDocumentsApi.list(S.s0397);
    expect(bl.status).toBe("issued");
    expect((await apiError(transportDocumentsApi.update(S.s0397, bl.id, { number: "X" }))).code).toBe("transport_document_issued");
    expect((await transportDocumentsApi.update(S.s0397, bl.id, { notes: "Originals with DHL 1234" })).data.notes).toBe("Originals with DHL 1234");
  });

  it("numbers are unique per type; issue needs one", async () => {
    const created = await transportDocumentsApi.create(S.s0433, { document_type_code: "BL", bl_form: "straight" });
    expect(created.data).toMatchObject({ status: "draft", level: "master", freight_terms: "collect" });
    await transportDocumentsApi.approveDraft(S.s0433, created.data.id);
    expect((await apiError(transportDocumentsApi.issue(S.s0433, created.data.id, { issue_date: today }))).code).toBe("number_required");
    const other = await transportDocumentsApi.create(S.s0433, { document_type_code: "BL", number: "ONEYMAA0001" });
    expect((await apiError(transportDocumentsApi.update(S.s0433, created.data.id, { number: "ONEYMAA0001" }))).code).toBe("transport_document_number_taken");
    expect(other.data.number).toBe("ONEYMAA0001");
  });

  it("bl_form is for BLs only; release time can't be in the future", async () => {
    expect((await apiError(transportDocumentsApi.create(S.s0431, { document_type_code: "AWB", bl_form: "order" }))).kind).toBe("validation");
    const [bl] = await transportDocumentsApi.list(S.s0397);
    expect((await apiError(transportDocumentsApi.release(S.s0397, bl.id, { method: "telex_release", released_at: new Date(Date.now() + 86_400_000).toISOString() }))).status).toBe(400);
  });

  it("gets one document", async () => {
    const [awb] = await transportDocumentsApi.list(S.s0431);
    expect((await transportDocumentsApi.get(S.s0431, awb.id)).document_type_code).toBe("AWB");
    expect((await apiError(transportDocumentsApi.get(S.s0431, "nope"))).kind).toBe("not_found");
  });
});
