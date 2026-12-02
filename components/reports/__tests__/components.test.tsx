import "@/components/ui/__tests__/helpers";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/components/ui/__tests__/helpers";
import { ROLE_PERMISSIONS } from "@/lib/permissions-map";
import { reportDefinition } from "@/lib/api/reports/catalogue";
import { runReport, type EngineContext } from "@/lib/api/reports/engine";
import { buildDataset } from "@/lib/api/reports/fixtures";
import { resetReportsMock } from "@/lib/api/reports";
import { setCurrentDemo } from "@/lib/auth/demo";
import type { ReportLabels } from "../context";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/reports/order-book",
  useSearchParams: () => new URLSearchParams(),
}));

const { ReportTable } = await import("../report-table");
const { ScheduleDialog } = await import("../schedule-dialog");

const NOW = Date.parse("2026-12-02T06:00:00Z");
const ctx: EngineContext = {
  now: NOW,
  timeZone: "Asia/Kolkata",
  baseCurrency: "INR",
  permissions: ROLE_PERMISSIONS.owner,
  fiscalStartMonth: 4,
  realisationDays: 270,
};
const labels: ReportLabels = {
  title: (k) => k,
  description: () => "",
  column: (c) => c.label,
  filter: (f) => f.label,
  group: () => "",
  code: (_f, c) => c,
  groupKey: (_g, _k, l) => l,
};

beforeEach(() => {
  push.mockReset();
  resetReportsMock();
  setCurrentDemo("demo_owner");
});
afterEach(() => setCurrentDemo(null));

describe("ReportTable", () => {
  const def = reportDefinition("order-book")!;
  const result = runReport(
    buildDataset(NOW),
    "order-book",
    { group_by: "buyer", limit: 500 },
    ctx,
  );
  const columns = result.columns.filter((c) => c.default_visible || c.pinned);

  it("shows the server's groups with counts, the footer total over every row, and sorts by header", () => {
    const onSort = vi.fn();
    render(
      <Providers>
        <ReportTable
          reportKey={def.key}
          result={result}
          rows={result.rows}
          columns={columns}
          labels={labels}
          sort="-delay_days"
          onSort={onSort}
          hasMore={false}
          loadingMore={false}
          onLoadMore={() => {}}
          today="2026-12-02"
          now={NOW}
        />
      </Providers>,
    );
    const table = screen.getByRole("table");
    const groupHeads = within(table)
      .getAllByRole("rowheader")
      .filter((h) => h.getAttribute("scope") === "rowgroup");
    expect(groupHeads.length).toBe(result.groups.length);
    expect(within(table).getByText("Total")).toBeTruthy();
    expect(within(table).getByText(`${result.total_count} rows`)).toBeTruthy();
    expect(
      within(table)
        .getByRole("columnheader", { name: /Delay/ })
        .getAttribute("aria-sort"),
    ).toBe("descending");
    fireEvent.click(within(table).getByRole("button", { name: "Delay" }));
    expect(onSort).toHaveBeenCalledWith("delay_days");
  });

  it("opens a row with Enter and moves with J/K", () => {
    render(
      <Providers>
        <ReportTable
          reportKey={def.key}
          result={{ ...result, group_by: null, groups: [] }}
          rows={result.rows}
          columns={columns}
          labels={labels}
          sort={null}
          hasMore={false}
          loadingMore={false}
          onLoadMore={() => {}}
          today="2026-12-02"
          now={NOW}
        />
      </Providers>,
    );
    const rows = document.querySelectorAll<HTMLElement>(
      "tbody tr[data-row-index]",
    );
    rows[0].focus();
    fireEvent.keyDown(rows[0], { key: "j" });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(rows[1], { key: "Enter" });
    expect(push).toHaveBeenCalledWith(result.rows[1].href);
  });

  it("says when more rows are loaded on demand", () => {
    const onLoadMore = vi.fn();
    render(
      <Providers>
        <ReportTable
          reportKey={def.key}
          result={{ ...result, group_by: null, groups: [] }}
          rows={result.rows.slice(0, 5)}
          columns={columns}
          labels={labels}
          sort={null}
          hasMore
          loadingMore={false}
          onLoadMore={onLoadMore}
          today="2026-12-02"
          now={NOW}
        />
      </Providers>,
    );
    expect(screen.getByText(`5 of ${result.total_count} rows`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show more rows" }));
    expect(onLoadMore).toHaveBeenCalled();
  });
});

describe("ScheduleDialog (RPT-15)", () => {
  it("an outside address turns the action into 'Schedule and ask for approval' and the schedule waits", async () => {
    const onSaved = vi.fn();
    render(
      <Providers>
        <ScheduleDialog
          open
          onClose={() => {}}
          target={{
            kind: "report",
            report_key: "order-book",
            saved_view_id: null,
          }}
          onSaved={onSaved}
        />
      </Providers>,
    );
    const dialog = await screen.findByRole("dialog", { hidden: true });
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Name", hidden: true }),
      { target: { value: "Order book to our agent" } },
    );
    expect(
      within(dialog).getByRole("button", {
        name: "Schedule report",
        hidden: true,
      }),
    ).toBeTruthy();
    const input = within(dialog).getByLabelText("Add a person or email");
    fireEvent.change(input, {
      target: { value: "agent@harbour-agency.example" },
    });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() =>
      expect(
        within(dialog).getAllByText(/Outside the company/).length,
      ).toBeGreaterThan(0),
    );
    const submit = within(dialog).getByRole("button", {
      name: "Schedule and ask for approval",
      hidden: true,
    });
    fireEvent.click(submit);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onSaved.mock.calls[0][0].status).toBe("pending_approval");
    expect(onSaved.mock.calls[0][0].approval_id).toBeTruthy();
  });

  it("shows field errors from the same rules as the server before saving", async () => {
    render(
      <Providers>
        <ScheduleDialog
          open
          onClose={() => {}}
          target={{
            kind: "report",
            report_key: "order-book",
            saved_view_id: null,
          }}
        />
      </Providers>,
    );
    const dialog = await screen.findByRole("dialog", { hidden: true });
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Schedule report",
        hidden: true,
      }),
    );
    await waitFor(() =>
      expect(within(dialog).getByText("Name it")).toBeTruthy(),
    );
  });
});
