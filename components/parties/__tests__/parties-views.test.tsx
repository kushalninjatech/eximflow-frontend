import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOrdersMock } from "@/lib/api/orders";
import { partiesApi, resetPartiesMock } from "@/lib/api/parties/legacy";
import { FindProvider } from "@/components/search/find";
import { ToastProvider } from "@/components/ui/toast";
import { partyCalendarEvents, partyTimelineRows } from "../party-schedule";
import { PartiesScreen } from "../parties-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/parties",
  useSearchParams: () => new URLSearchParams(),
}));

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <FindProvider>
          <PartiesScreen />
        </FindProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("Parties views and search", () => {
  beforeEach(() => {
    resetPartiesMock();
    resetOrdersMock();
  });
  afterEach(() => cleanup());

  it("one search field filters the directory and the board", async () => {
    renderScreen();
    const directory = await screen.findByRole("region", { name: "Directory" });
    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search parties" }), "hamburg");
    await waitFor(() => expect(within(directory).getAllByRole("button")).toHaveLength(3));

    await userEvent.click(screen.getByRole("tab", { name: "Board" }));
    const board = await screen.findByRole("region", { name: "Parties board" });
    expect(within(board).getByRole("group", { name: "Customers, 2" })).toBeInTheDocument();
    expect(within(board).getByRole("group", { name: "Carriers, 1" })).toBeInTheDocument();
    expect(within(board).getByRole("group", { name: "Banks, 0" })).toBeInTheDocument();
  });

  it("timeline and calendar show only the parties the search finds", async () => {
    await partiesApi.saveViewPreferences({ layout: "timeline", group_by: "type", show_empty: false });
    renderScreen();
    const timeline = await screen.findByRole("region", { name: "Parties timeline" });
    await within(timeline).findAllByRole("button", { name: /^BlueWave Logistics,/ });
    await userEvent.type(screen.getByRole("searchbox", { name: "Search parties" }), "maersk");
    await waitFor(() => expect(within(timeline).queryAllByRole("button", { name: /^BlueWave Logistics,/ })).toHaveLength(0));
    expect(within(timeline).getAllByRole("button", { name: /^Maersk,/ }).length).toBeGreaterThan(0);
  });
});

describe("party schedule", () => {
  beforeEach(() => {
    resetPartiesMock();
    resetOrdersMock();
  });

  it("shows a shipment's sailing once, on the first visible party", async () => {
    const rows = (await partiesApi.list({})).items;
    const schedule = await partiesApi.schedule();
    const ev = partyCalendarEvents(rows, schedule, Date.now(), () => {});
    const sails = ev.filter((e) => e.title === "EXP-0418 sails");
    expect(sails).toHaveLength(1);
    expect(sails[0].meta).toBe("Rhein Chemie Handels GmbH +3");
    const onlyForwarders = partyCalendarEvents(rows.filter((p) => p.type === "forwarder"), schedule, Date.now(), () => {});
    expect(onlyForwarders.find((e) => e.title === "EXP-0418 sails")?.meta).toBe("BlueWave Logistics");
    expect(ev.find((e) => e.title === "Payment due (CAD) · Rhein Chemie Handels GmbH")?.meta).toBe("EXP-0393 · $71K");
  });

  it("timeline rows carry order and shipment windows", async () => {
    const rows = (await partiesApi.list({})).items;
    const tl = partyTimelineRows(rows, await partiesApi.schedule(), Date.now(), () => {});
    const rhein = tl.find((r) => r.id === "rhein-chemie")!;
    expect(rhein.subtitle).toBe("Customer · 1 order · 2 shipments");
    expect(rhein.bars.map((b) => b.tone)).toEqual(["soft", "action", "action"]);
    expect(tl.some((r) => r.id === "coastal-bank")).toBe(false);
  });
});
