import { beforeEach, describe, expect, it } from "vitest";
import { getApprovalMock, listApprovalsMock, resetApprovalsMock } from "@/lib/api/approvals/mock-state";
import { documentsApi } from "@/lib/api/documents/legacy";
import { decideFindingMock, getDocumentMock, listDocumentsMock, resetDocumentsMock, sendCorrectionMock } from "@/lib/api/documents/legacy/mock-state";

beforeEach(() => {
  resetDocumentsMock();
  resetApprovalsMock();
});

describe("documents mock", () => {
  it("the BL draft for EXP-0409 has 17 fields, 3 findings and lowest confidence 0.93", async () => {
    const d = await documentsApi.get("doc-bl-0409");
    expect(d.fields_count).toBe(17);
    expect(d.lowest_confidence).toBe(0.93);
    expect(d.findings.map((f) => [f.n, f.title, f.severity])).toEqual([
      [1, "Consignee name incomplete", "blocking"],
      [2, "HS code differs from invoice", "blocking"],
      [3, "Notify party not as instructed", "warning"],
    ]);
    expect(d.fields.filter((f) => f.status === "match")).toHaveLength(14);
    expect(d.finding_counts).toEqual({ blocking: 2, warning: 1, open: 3, open_blocking: 2, to_correct: 0, total: 3 });
  });

  it("lists newest first and filters by review status", () => {
    expect(listDocumentsMock().map((d) => d.id)).toEqual(["doc-coa-0415", "doc-bl-0409", "doc-bk-0418", "doc-pl-0415", "doc-coo-0402"]);
    expect(listDocumentsMock("needs_review").map((d) => d.id)).toEqual(["doc-bl-0409", "doc-bk-0418"]);
    expect(listDocumentsMock("checked")).toHaveLength(2);
  });

  it("unknown id is a 404", async () => {
    await expect(documentsApi.get("doc-nope")).rejects.toMatchObject({ status: 404 });
  });

  it("decisions update the open count and can be undone", () => {
    decideFindingMock("doc-bl-0409", "fnd-0409-1", "correct");
    expect(getDocumentMock("doc-bl-0409").finding_counts.open).toBe(2);
    decideFindingMock("doc-bl-0409", "fnd-0409-1", null);
    expect(getDocumentMock("doc-bl-0409").finding_counts.open).toBe(3);
  });

  it("cannot send until every finding has a decision", () => {
    decideFindingMock("doc-bl-0409", "fnd-0409-1", "correct");
    expect(() => sendCorrectionMock("doc-bl-0409")).toThrow(/2 findings still need a decision/);
  });

  it("sending creates an approval in the approvals queue with only the corrections", () => {
    decideFindingMock("doc-bl-0409", "fnd-0409-1", "correct");
    decideFindingMock("doc-bl-0409", "fnd-0409-2", "correct");
    decideFindingMock("doc-bl-0409", "fnd-0409-3", "dismiss");
    const res = sendCorrectionMock("doc-bl-0409");
    expect(res.approval_id).toBeTruthy();
    expect(res.document.review).toBe("correction_requested");
    expect(res.document.correction_approval_id).toBe(res.approval_id);

    const a = getApprovalMock(res.approval_id!);
    expect(a.status).toBe("pending");
    expect(a.target.name).toBe("BlueWave Logistics");
    expect(a.shipment_ref).toBe("EXP-0409");
    expect(a.reasoning.reasoning).toContain("2 to correct, 1 marked not an issue");
    expect(listApprovalsMock().items[0].id).toBe(a.id);
    // the Document check's earlier draft for the same document is replaced, not duplicated
    expect(listApprovalsMock().items.filter((x) => x.document_id === "doc-bl-0409")).toHaveLength(1);

    expect(() => decideFindingMock("doc-bl-0409", "fnd-0409-3", "correct")).toThrow(/already sent/);
  });

  it("with nothing to correct the document is marked checked and no approval is created", () => {
    decideFindingMock("doc-bk-0418", "fnd-0418-1", "accept");
    const before = listApprovalsMock().items.length;
    const res = sendCorrectionMock("doc-bk-0418");
    expect(res.approval_id).toBeNull();
    expect(res.document.review).toBe("checked");
    expect(listApprovalsMock().items).toHaveLength(before);
  });
});
