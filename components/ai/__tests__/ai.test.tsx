import { Providers } from "@/components/ui/__tests__/helpers";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiMode } from "@/lib/api/core";
import { resetMockGates, setMockWorkspaceAi } from "@/lib/api/me";
import { setCurrentDemo } from "@/lib/auth/demo";
import { AiLabel, ApprovalCard, AutonomyBadge, Confidence, DraftReviewDialog, DraftWithAiButton, EvidenceLink, SuggestionField, createAiDraft, evidenceHref, registerDraftFixture, type AiSuggestion } from "@/components/ai";

beforeEach(() => {
  setApiMode("mock");
  setCurrentDemo("demo_owner");
});
afterEach(() => {
  resetMockGates();
  setCurrentDemo(null);
  setApiMode(null);
});

const S: AiSuggestion = { value: "DEHAM", display: "Hamburg (DEHAM)", confidence: 0.96, evidence: [{ document_id: "doc_rfq", page: 1, bbox: [0.1, 0.2, 0.3, 0.25], quote: "CIF Hamburg", source_label: "RFQ email" }], reasoning: "The buyer asked for CIF Hamburg." };

function Field({ suggestion = S, onAccept = () => {}, onReject = () => {} }: { suggestion?: AiSuggestion | null; onAccept?: () => void; onReject?: () => void }) {
  const [v, setV] = useState("");
  return (
    <>
      <SuggestionField label="Port of discharge" value={v} onChange={setV} suggestion={suggestion} onAccept={onAccept} onReject={onReject} />
      <output data-testid="v">{v}</output>
    </>
  );
}

describe("marks and confidence", () => {
  it("say AI and confidence in plain words, warn below the threshold", () => {
    render(
      <>
        <AiLabel>Suggested by AI</AiLabel>
        <Confidence value={0.97} />
        <Confidence value={0.62} />
      </>,
    );
    expect(screen.getByText("Suggested by AI")).toBeInTheDocument();
    expect(screen.getByText("97% confident")).toBeInTheDocument();
    expect(screen.getByText("62% confident").parentElement?.className).toContain("text-warn-ink");
    expect(screen.getByText(/Check this/)).toBeInTheDocument();
  });
  it("evidence opens the document at the page and box, or the message", () => {
    expect(evidenceHref(S.evidence[0])).toBe("/documents/doc_rfq?page=1&box=0.1%2C0.2%2C0.3%2C0.25");
    expect(evidenceHref({ document_id: "msg_1", source_label: "Email", quote: "pay Friday" })).toBe("/inbox?message=msg_1&quote=pay%20Friday");
    const onOpen = vi.fn();
    render(<EvidenceLink evidence={S.evidence[0]} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "Open evidence: RFQ email" }));
    expect(onOpen).toHaveBeenCalled();
  });
});

describe("SuggestionField", () => {
  it("Tab accepts the ghost value", () => {
    const onAccept = vi.fn();
    render(<Field onAccept={onAccept} />);
    const input = screen.getByLabelText("Port of discharge");
    fireEvent.keyDown(input, { key: "Tab" });
    expect(screen.getByTestId("v")).toHaveTextContent("DEHAM");
    expect(onAccept).toHaveBeenCalled();
    expect(screen.getByText("Suggested by AI")).toBeInTheDocument();
  });
  it("Esc rejects and the suggestion goes away", () => {
    const onReject = vi.fn();
    render(<Field onReject={onReject} />);
    fireEvent.keyDown(screen.getByLabelText("Port of discharge"), { key: "Escape" });
    expect(onReject).toHaveBeenCalled();
    expect(screen.queryByText("Suggested by AI")).toBeNull();
  });
  it("is a plain input when AI is off", () => {
    render(<Field suggestion={null} />);
    expect(screen.queryByText(/Suggested by AI/)).toBeNull();
  });
});

describe("Draft with AI", () => {
  it("drafts only what's empty or different", async () => {
    const d = await createAiDraft("quotation", { current: { incoterm: "CIF", buyer_id: "" } });
    expect(d.fields.map((f) => f.path)).not.toContain("incoterm");
    expect(d.fields.map((f) => f.path)).toContain("buyer_id");
    expect(d.run.prompt_version).toBe("quotation@3");
    registerDraftFixture("custom", () => ({ fields: [{ path: "x", label: "X", value: "1", confidence: 0.9, evidence: [] }], missing: [] }));
    expect((await createAiDraft("custom", {})).fields[0].value).toBe("1");
  });
  it("review applies only the chosen fields; low confidence starts unticked", async () => {
    const onApply = vi.fn();
    const draft = await createAiDraft("quotation", {});
    render(<DraftReviewDialog draft={draft} onApply={onApply} onClose={() => {}} />);
    const apply = screen.getByRole("button", { name: /Use \d+ fields/, hidden: true });
    await userEvent.click(apply);
    const paths = onApply.mock.calls[0][0].map((f: { path: string }) => f.path);
    expect(paths).toContain("incoterm");
    expect(paths).not.toContain("currency"); // 82% → unticked
  });
  it("the button is hidden when AI is off", async () => {
    setMockWorkspaceAi(false);
    render(
      <Providers>
        <DraftWithAiButton formKind="quotation" onApply={() => {}} />
      </Providers>,
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("button", { name: "Draft with AI" })).toBeNull();
  });
  it("the button drafts and opens the review when AI is on", async () => {
    const onApply = vi.fn();
    render(
      <Providers>
        <DraftWithAiButton formKind="party" current={{}} onApply={onApply} />
      </Providers>,
    );
    const btn = await screen.findByRole("button", { name: "Draft with AI" });
    await userEvent.click(btn);
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument(), { timeout: 4000 });
    await userEvent.click(screen.getByRole("button", { name: /Use \d+ fields/, hidden: true }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ country: "US" }), expect.any(Array));
  });
});

describe("ApprovalCard", () => {
  it("A approves, then undo window, then Sent for you", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onApprove = vi.fn();
    const onUndo = vi.fn();
    render(<ApprovalCard title="Send payment reminder" source="Collections desk" policy={{ level: "always_ask" }} risks={[{ key: "first_contact" }]} onApprove={onApprove} onUndo={onUndo} onReject={() => {}} undoSeconds={5} />);
    expect(screen.getByText("First contact")).toBeInTheDocument();
    const card = screen.getByRole("article", { name: "Send payment reminder" });
    card.focus();
    await act(async () => {
      fireEvent.keyDown(card, { key: "a" });
    });
    expect(onApprove).toHaveBeenCalled();
    expect(screen.getByText(/Sending in 0:0\d/)).toBeInTheDocument();
    for (let i = 0; i < 8; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    await waitFor(() => expect(screen.getByText("Sent for you")).toBeInTheDocument());
    vi.useRealTimers();
  });
  it("R asks for a reason before rejecting", async () => {
    const onReject = vi.fn();
    render(<ApprovalCard title="Send reminder" source="Collections desk" onApprove={() => {}} onReject={onReject} />);
    const card = screen.getByRole("article");
    card.focus();
    fireEvent.keyDown(card, { key: "r" });
    const reject = screen.getByRole("button", { name: "Reject suggestion" });
    expect(reject).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Why reject this?"), "Wrong contact");
    await userEvent.click(reject);
    expect(onReject).toHaveBeenCalledWith("Wrong contact");
    expect(await screen.findByText(/Rejected/)).toBeInTheDocument();
  });
  it("AutonomyBadge names the level", () => {
    render(<AutonomyBadge level="never" />);
    expect(screen.getByText("Never automatic")).toBeInTheDocument();
  });
});
