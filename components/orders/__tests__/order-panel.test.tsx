import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOrdersMock } from "@/lib/api/orders";
import { ToastProvider } from "@/components/ui/toast";
import { OrderPanel } from "../order-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

function renderPanel(id: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <OrderPanel id={id} now={Date.now()} onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("OrderPanel", () => {
  beforeEach(() => resetOrdersMock());
  afterEach(() => cleanup());

  it("shows the requirement, AI analysis with confidence, gaps and exact quotation lines", async () => {
    renderPanel("ord-rfq-0231");
    expect(await screen.findByRole("heading", { name: "AI analysis" })).toBeInTheDocument();
    expect(screen.getByText(/Please quote for Paracetamol API/)).toBeInTheDocument();
    expect(screen.getByText("1 gap surfaced")).toBeInTheDocument();
    expect(screen.getByText("96% confident")).toBeInTheDocument();
    expect(screen.getByText("$96,000")).toBeInTheDocument();
    expect(screen.getByText("$98,258")).toBeInTheDocument();
  });

  it("reveals evidence for a field", async () => {
    renderPanel("ord-rfq-0231");
    await userEvent.click(await screen.findByRole("button", { name: /Grade/ }));
    expect(screen.getByText("“EP 10.0 grade”")).toBeInTheDocument();
  });

  it("creates the quotation draft and points to Approvals", async () => {
    renderPanel("ord-rfq-0231");
    await userEvent.click(await screen.findByRole("button", { name: "Create quotation QT-26-118" }));
    expect(await screen.findByText("✓ Quotation QT-26-118 drafted · waiting in Approvals")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review in Approvals →" })).toHaveAttribute("href", "/approvals");
    expect(screen.queryByRole("button", { name: "Create quotation QT-26-118" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask buyer about retest period" })).toBeInTheDocument();
  });
});
