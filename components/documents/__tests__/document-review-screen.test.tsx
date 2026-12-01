import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApprovalsMock } from "@/lib/api/approvals/mock-state";
import { resetDocumentsMock } from "@/lib/api/documents/legacy/mock-state";
import { ToastProvider } from "@/components/ui/toast";
import { DocumentReviewScreen } from "../document-review-screen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }) }));

function renderScreen(id = "doc-bl-0409") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <DocumentReviewScreen id={id} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetDocumentsMock();
  resetApprovalsMock();
  push.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => cleanup());

describe("DocumentReviewScreen", () => {
  it("keyboard: J/K move, A accepts, ⌘↵ sends only once every finding has a decision", async () => {
    renderScreen();
    expect(await screen.findByRole("heading", { level: 1, name: "3 findings need a decision" })).toBeInTheDocument();
    const send = screen.getByRole("button", { name: /Send correction request to forwarder/ });
    expect(send).toBeDisabled();
    expect(screen.getByText("Decide on 3 more findings to send")).toBeInTheDocument();

    // ⌘↵ does nothing while findings are open
    fireEvent.keyDown(window, { key: "Enter", metaKey: true });
    expect(push).not.toHaveBeenCalled();

    const cards = screen.getAllByRole("article");
    fireEvent.click(within(cards[0]).getByRole("button", { name: "Add to correction request" }));
    expect(await within(cards[0]).findByText("Added to correction request")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "j" });
    expect(cards[1]).toHaveAttribute("aria-current", "true");
    fireEvent.keyDown(window, { key: "k" });
    expect(cards[0]).toHaveAttribute("aria-current", "true");
    fireEvent.keyDown(window, { key: "j" });
    fireEvent.keyDown(window, { key: "a" });
    expect(await within(cards[1]).findByText("Accepted as is")).toBeInTheDocument();
    // A moves on to the next open finding
    expect(cards[2]).toHaveAttribute("aria-current", "true");
    fireEvent.click(within(cards[2]).getByRole("button", { name: "Not an issue" }));
    expect(await screen.findByText("3 of 3 resolved")).toBeInTheDocument();
    expect(send).toBeEnabled();

    await act(async () => {
      fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/approvals\?id=apr-bl-0409-r1-/)));
  });

  it("letters are ignored while typing in a field", async () => {
    renderScreen();
    await screen.findByRole("heading", { level: 1, name: "3 findings need a decision" });
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "a" });
    expect(screen.queryByText("Accepted as is")).not.toBeInTheDocument();
    input.remove();
  });

  it("zoom buttons scale the page", async () => {
    renderScreen();
    const page = await screen.findByRole("document", { name: /BL draft v2/ });
    expect(page.style.zoom).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(page.style.zoom).toBe("1.25");
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(page.style.zoom).toBe("0.75");
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
  });

  it("unknown id shows not found", async () => {
    renderScreen("doc-nope");
    expect(await screen.findByRole("heading", { level: 1, name: "Document not found" })).toBeInTheDocument();
  });
});
