import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ordersApi, resetOrdersMock } from "@/lib/api/orders";
import { FindProvider } from "@/components/search/find";
import { ToastProvider } from "@/components/ui/toast";
import { orderCalendarEvents, orderTimelineRows } from "../schedule";
import { OrdersScreen } from "../orders-screen";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => "/orders",
  useSearchParams: () => new URLSearchParams(),
}));

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <FindProvider>
          <OrdersScreen />
        </FindProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("Orders views and search", () => {
  beforeEach(() => {
    resetOrdersMock();
    replace.mockClear();
  });
  afterEach(() => cleanup());

  it("search filters the board, and the same set shows in the other views", async () => {
    renderScreen();
    const board = await screen.findByRole("region", { name: "Orders board" });
    await within(board).findByText("RFQ-0231");
    // Every stage column is there, so there is always somewhere to drop.
    expect(within(board).getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual(["Requirements, 3", "Quotation sent, 3", "PO received, 2", "PI issued, 1"]);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search orders" }), "cotton");
    await waitFor(() => expect(within(board).queryByText("RFQ-0231")).toBeNull());
    expect(within(board).getByText("QT-26-114")).toBeInTheDocument();
    expect(within(board).getByText("QT-26-109")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "List" }));
    const list = await screen.findByRole("region", { name: "Orders list" });
    expect(within(list).getAllByRole("button", { name: /Busan|Nordtex/ })).toHaveLength(2);

    await userEvent.click(screen.getByRole("tab", { name: "Timeline" }));
    const timeline = await screen.findByRole("region", { name: "Orders timeline" });
    expect(within(timeline).getAllByRole("button", { name: /^QT-26-1(14|09),/ }).length).toBeGreaterThan(0);
    expect(within(timeline).queryByRole("button", { name: /^RFQ-0231,/ })).toBeNull();

    await userEvent.click(screen.getByRole("searchbox", { name: "Search orders" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(timeline).getAllByRole("button", { name: /^RFQ-0231,/ }).length).toBeGreaterThan(0));
  });

  it("locks the board when grouped by a worked-out field", async () => {
    await ordersApi.saveViewPreferences({ layout: "board", group_by: "next_step", show_empty: false });
    renderScreen();
    const board = await screen.findByRole("region", { name: "Orders board" });
    expect(within(board).getByText(/Next step follows each order's open actions/)).toBeInTheDocument();
    expect(within(board).queryAllByRole("button", { name: /./ }).some((b) => b.getAttribute("aria-roledescription"))).toBe(false);
  });
});

describe("order schedule", () => {
  beforeEach(() => resetOrdersMock());

  it("timeline: one row per order with the stage bars and due marks", async () => {
    const rows = (await ordersApi.list({ view: "all", group_by: "stage" })).groups.flatMap((g) => g.items);
    const tl = orderTimelineRows(rows, Date.now(), () => {});
    expect(tl).toHaveLength(9);
    const pi = tl.find((r) => r.id === "ord-rfq-0198")!;
    expect(pi.bars.map((b) => b.tone)).toEqual(["neutral", "soft", "action", "ok"]);
    expect(pi.marks?.map((m) => m.label)).toEqual(["Advance due", "Requested delivery"]);
    const qt = tl.find((r) => r.id === "ord-rfq-0219")!;
    expect(qt.caption).toMatch(/^Valid to \d+ \w+$/);
    expect(qt.ariaLabel).toMatch(/valid to .+, delivery by /);
  });

  it("calendar: follow-ups, quotation expiry, PI and advance due, deliveries", async () => {
    const rows = (await ordersApi.list({ view: "all", group_by: "stage" })).groups.flatMap((g) => g.items);
    const ev = orderCalendarEvents(rows, Date.now(), () => {});
    const titles = ev.map((e) => e.title);
    expect(titles).toContain("Quotation expires · Busan Textile Co.");
    expect(titles).toContain("Issue PI · Rhein Chemie Handels GmbH");
    expect(titles).toContain("Advance due · Scheldt Chemicals NV");
    expect(titles.filter((t) => t.startsWith("Requested delivery"))).toHaveLength(9);
    expect(ev.find((e) => e.title === "Follow up · Nordtex GmbH")?.tone).toBe("warn");
  });
});
