import { describe, expect, it } from "vitest";
import { awbWithCheckDigit, canMove, currentDocument, defaultReleaseMethod, defaultTypeForMode, documentCode, editableFields, formatAwbNumber, freightTermsForIncoterm, issueNeedsNumber, lcConflicts, nextAction, nextStatus, releaseMethodsFor, statusStep, updateResetsApproval, validateAwbNumber, validateCreate, validateUpdate } from "../logic";
import type { TransportDocument } from "../types";

const td = (over: Partial<TransportDocument> = {}): TransportDocument => ({
  id: "t1",
  shipment_id: "s1",
  booking_id: null,
  document_type_code: "BL",
  document_type_name: "Bill of lading",
  level: "master",
  status: "draft",
  status_label: "Draft received",
  number: "MEDUNH948120",
  bl_form: "order",
  freight_terms: "prepaid",
  originals_count: 3,
  copies_count: 3,
  issuer_id: null,
  place_of_issue: null,
  issue_date: null,
  issued_at: null,
  on_board_date: null,
  draft_received_at: "2026-12-01T00:00:00Z",
  draft_document_id: null,
  draft_approved_at: null,
  draft_approved_by: null,
  document_id: null,
  amendment_notes: null,
  notes: null,
  release_method: null,
  release_reference: null,
  released_at: null,
  released_to_id: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...over,
});

describe("status machine", () => {
  it("moves one step at a time", () => {
    expect(nextStatus("draft")).toBe("draft_approved");
    expect(nextStatus("released")).toBeNull();
    expect(canMove("draft", "issued")).toBe(false);
    expect(canMove("issued", "released")).toBe(true);
    expect(nextAction("draft_approved")).toBe("issue");
    expect(statusStep("issued")).toBe(2);
  });

  it("after issue only notes and the issued copy change", () => {
    expect(editableFields(td({ status: "issued" }))).toEqual(["notes", "document_id"]);
    expect(validateUpdate(td({ status: "issued" }), { number: "X" })).toContain("transport_document_issued");
    expect(validateUpdate(td({ status: "issued" }), { notes: "x" })).toEqual([]);
  });

  it("a printed-field edit resets an approved draft; notes don't", () => {
    expect(updateResetsApproval(td({ status: "draft_approved" }), { originals_count: 2 })).toBe(true);
    expect(updateResetsApproval(td({ status: "draft_approved" }), { amendment_notes: "x" })).toBe(false);
    expect(updateResetsApproval(td({ status: "draft_approved" }), { originals_count: 3 })).toBe(false);
  });

  it("bl_form only on BLs; issue needs a number", () => {
    expect(validateCreate({ document_type_code: "AWB", bl_form: "order" })).toContain("bl_form_bl_only");
    expect(validateCreate({ originals_count: 120 })).toContain("count_range");
    expect(issueNeedsNumber(td({ number: null }), null)).toBe(true);
    expect(issueNeedsNumber(td({ number: null }), "X1")).toBe(false);
  });
});

describe("AWB numbers", () => {
  it("checks the mod-7 check digit", () => {
    expect(validateAwbNumber("176-12345675")).toEqual({ ok: true, value: "17612345675", code: null });
    expect(validateAwbNumber("176-12345676")).toMatchObject({ ok: false, code: "check_digit", expected: 5 });
    expect(validateAwbNumber("17612")).toMatchObject({ ok: false, code: "format" });
    expect(awbWithCheckDigit("176", "4471203")).toBe("176-44712032");
    expect(formatAwbNumber("17612345675")).toBe("176-1234 5675");
    expect(validateCreate({ document_type_code: "AWB", number: "176-12345676" })).toContain("awb_number");
  });
});

describe("choices and LC hints", () => {
  it("type per mode, codes, release methods", () => {
    expect(defaultTypeForMode("air")).toBe("AWB");
    expect(defaultTypeForMode("sea")).toBe("BL");
    expect(documentCode(td({ level: "house" }))).toBe("HBL");
    expect(releaseMethodsFor(td({ bl_form: "sea_waybill" }))).toContain("sea_waybill");
    expect(releaseMethodsFor(td({ document_type_code: "AWB", bl_form: null }))).not.toContain("originals_couriered");
    expect(defaultReleaseMethod(td(), "lc")).toBe("bank_presentation");
    expect(defaultReleaseMethod(td(), "open")).toBe("originals_couriered");
  });

  it("freight terms per Incoterm and LC conflicts", () => {
    expect(freightTermsForIncoterm("CIF")).toBe("prepaid");
    expect(freightTermsForIncoterm("FOB")).toBe("collect");
    expect(lcConflicts(td({ originals_count: 2, bl_form: "straight", freight_terms: "collect" }), { originals_required: 3, to_order: true }, "CIF")).toEqual(["originals_count", "bl_form_not_order", "freight_terms"]);
    expect(lcConflicts(td(), { originals_required: 3, to_order: true }, "CIF")).toEqual([]);
  });

  it("current document prefers the master", () => {
    expect(currentDocument([td({ id: "h", level: "house", created_at: "2026-12-02T00:00:00Z" }), td({ id: "m" })])?.id).toBe("m");
  });
});
