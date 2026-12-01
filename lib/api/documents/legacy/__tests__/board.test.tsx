import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetApprovalsMock } from "@/lib/api/approvals/mock-state";
import type { Page } from "@/lib/api/core";
import { documentsApi, documentsKeys, matchesDocument, reviewMoveRefusal, useMoveDocument, type DocumentSummary } from "@/lib/api/documents/legacy";
import { decideFindingMock, getDocumentMock, listDocumentsMock, resetDocumentsMock, setReviewMock } from "@/lib/api/documents/legacy/mock-state";

beforeEach(() => {
  resetDocumentsMock();
  resetApprovalsMock();
  vi.restoreAllMocks();
});

const doc = (id: string) => listDocumentsMock().find((d) => d.id === id)!;

describe("review move guard", () => {
  it("refuses Needs review → Checked while findings are undecided, naming the blocking ones first", () => {
    expect(reviewMoveRefusal(doc("doc-bl-0409"), "checked")).toBe("Decide the 2 blocking findings first");
    decideFindingMock("doc-bl-0409", "fnd-0409-1", "accept");
    decideFindingMock("doc-bl-0409", "fnd-0409-2", "dismiss");
    expect(reviewMoveRefusal(doc("doc-bl-0409"), "checked")).toBe("Decide the 1 open finding first");
  });

  it("refuses Checked when a finding is marked for correction: that request goes through Approvals", () => {
    decideFindingMock("doc-bk-0418", "fnd-0418-1", "correct");
    expect(reviewMoveRefusal(doc("doc-bk-0418"), "checked")).toMatch(/1 finding is marked for correction/);
  });

  it("allows Checked once every finding is decided without corrections, and reopening a checked one", () => {
    decideFindingMock("doc-bk-0418", "fnd-0418-1", "accept");
    expect(reviewMoveRefusal(doc("doc-bk-0418"), "checked")).toBeNull();
    expect(reviewMoveRefusal(doc("doc-pl-0415"), "needs_review")).toBeNull();
  });

  it("never moves into Correction requested or Reading, nor out of Reading or a sent correction", () => {
    expect(reviewMoveRefusal(doc("doc-bl-0409"), "correction_requested")).toMatch(/sent from the review/);
    expect(reviewMoveRefusal(doc("doc-pl-0415"), "reading")).toMatch(/can’t go back/);
    expect(reviewMoveRefusal(doc("doc-coa-0415"), "needs_review")).toMatch(/Still being read/);
    decideFindingMock("doc-bl-0409", "fnd-0409-1", "correct");
    decideFindingMock("doc-bl-0409", "fnd-0409-2", "correct");
    decideFindingMock("doc-bl-0409", "fnd-0409-3", "accept");
    // the board refuses; only the review's send creates the request
    expect(reviewMoveRefusal(doc("doc-bl-0409"), "checked")).toMatch(/2 findings are marked for correction/);
  });

  it("the mock mirrors the guard with a 422/409 and a human reason", () => {
    expect(() => setReviewMock("doc-bl-0409", "checked")).toThrow(expect.objectContaining({ status: 422, message: "Decide the 2 blocking findings first" }));
    expect(() => setReviewMock("doc-coa-0415", "checked")).toThrow(expect.objectContaining({ status: 409 }));
    expect(getDocumentMock("doc-bl-0409").review).toBe("needs_review");
  });

  it("the mock marks checked with a time and reopens without sending anything", () => {
    decideFindingMock("doc-bk-0418", "fnd-0418-1", "dismiss");
    const checked = setReviewMock("doc-bk-0418", "checked");
    expect(checked.review).toBe("checked");
    expect(checked.reviewed_at).toBeTruthy();
    const reopened = setReviewMock("doc-pl-0415", "needs_review");
    expect(reopened).toMatchObject({ review: "needs_review", reviewed_at: null });
    expect(getDocumentMock("doc-pl-0415").correction_approval_id).toBeNull();
  });
});

describe("search", () => {
  it("matches document type, shipment ref and source, every word", () => {
    const ids = (q: string) => listDocumentsMock().filter((d) => matchesDocument(d, q)).map((d) => d.id);
    expect(ids("")).toHaveLength(5);
    expect(ids("packing")).toEqual(["doc-pl-0415"]);
    expect(ids("exp-0415")).toEqual(["doc-coa-0415", "doc-pl-0415"]);
    expect(ids("bluewave")).toEqual(["doc-bl-0409", "doc-bk-0418", "doc-coo-0402"]);
    expect(ids("hapag booking")).toEqual(["doc-bk-0418"]);
    expect(ids("nothing-like-this")).toEqual([]);
  });
});

describe("useMoveDocument", () => {
  function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page: Page<DocumentSummary> = { items: listDocumentsMock(), next_cursor: null };
    client.setQueryData(documentsKeys.list("all"), page);
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMoveDocument(), { wrapper });
    const review = (id: string) => client.getQueryData<Page<DocumentSummary>>(documentsKeys.list("all"))!.items.find((d) => d.id === id)!.review;
    return { result, review };
  }

  it("moves the card in the cached list at once and keeps it after the server agrees", async () => {
    let release!: () => void;
    const real = documentsApi.setReview;
    vi.spyOn(documentsApi, "setReview").mockImplementation((id, r) => new Promise((res) => (release = () => res(real(id, r)))));
    const { result, review } = setup();
    let done!: Promise<unknown>;
    act(() => {
      done = result.current.mutateAsync({ id: "doc-pl-0415", review: "needs_review" });
    });
    await waitFor(() => expect(review("doc-pl-0415")).toBe("needs_review"));
    await act(async () => {
      release();
      await done;
    });
    await waitFor(() => expect(review("doc-pl-0415")).toBe("needs_review"));
    expect(getDocumentMock("doc-pl-0415").review).toBe("needs_review");
  });

  it("rolls back when the server refuses", async () => {
    const { result, review } = setup();
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "doc-bl-0409", review: "checked" })).rejects.toMatchObject({ status: 422 });
    });
    expect(review("doc-bl-0409")).toBe("needs_review");
  });
});
