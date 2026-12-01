import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCurrentDemo } from "@/lib/auth/demo";
import { keysForEvent } from "@/lib/api/stream/registry";
import { reportKeysForEvent, reportsMock, resetReportsMock } from "../index";
import {
  reportsKeys,
  useDeleteReportView,
  usePauseSchedule,
  useReport,
  useReportCatalogue,
  useReportDefinition,
  useReportExport,
  useReportViews,
  useSchedules,
  useUpdateDashboard,
  useDashboards,
  useWidgetData,
} from "../hooks";
import type { DashboardWidget } from "../types";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  setCurrentDemo("demo_owner");
  resetReportsMock();
});
afterEach(() => setCurrentDemo(null));

describe("report hooks", () => {
  it("loads the catalogue and one definition", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ cat: useReportCatalogue(), def: useReportDefinition("lc") }), { wrapper });
    await waitFor(() => expect(result.current.def.data).not.toBeNull());
    expect(result.current.cat.data!.items).toHaveLength(12);
    expect(result.current.def.data!.screen).toBe("RPT-10");
    expect(result.current.def.baseCurrency).toBe("INR");
  });

  it("pages a report with totals from the first page", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useReport("shipment-register", {}, { limit: 10 }), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(10));
    const total = result.current.first!.total_count;
    expect(total).toBeGreaterThan(10);
    expect(result.current.hasMore).toBe(true);
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(Math.min(20, total)));
  });

  it("pauses a schedule optimistically, then settles on the server's copy", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useSchedules(), pause: usePauseSchedule() }), { wrapper });
    await waitFor(() => expect(result.current.list.items).toHaveLength(4));
    const s = result.current.list.items.find((x) => x.id === reportsMock.ids.schedule(1))!;
    expect(s.status).toBe("active");
    act(() => result.current.pause.mutate(s));
    await waitFor(() => expect(result.current.list.items.find((x) => x.id === s.id)!.status).toBe("paused"));
    await waitFor(() => expect(result.current.pause.isSuccess).toBe(true));
    expect(result.current.list.items.find((x) => x.id === s.id)!.version).toBe(s.version + 1);
  });

  it("rolls back an optimistic delete when the view is still in use", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ views: useReportViews("order-book"), del: useDeleteReportView("order-book") }), { wrapper });
    await waitFor(() => expect(result.current.views.data).toHaveLength(1));
    act(() => result.current.del.mutate(reportsMock.ids.view(1)));
    await waitFor(() => expect(result.current.del.isError).toBe(true));
    expect(result.current.views.data).toHaveLength(1);
  });

  it("rolls back a stale dashboard edit (412)", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useDashboards(), update: useUpdateDashboard() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));
    const d = result.current.list.data![0];
    act(() => result.current.update.mutate({ dashboard: { id: d.id, version: d.version - 1 }, body: { name: "Renamed" } }));
    await waitFor(() => expect(result.current.update.isError).toBe(true));
    expect(result.current.list.data![0].name).toBe("Owner overview");
  });

  it("exports and reports progress through callbacks", async () => {
    reportsMock.configure({ exportRunMs: 0 });
    const { wrapper } = setup();
    const { result } = renderHook(() => useReportExport({ intervalMs: 1 }), { wrapper });
    const onQueued = vi.fn();
    const onReady = vi.fn();
    const onFailed = vi.fn();
    const job = await result.current({ report: "lc", format: "csv", query: {} }, { onQueued, onReady, onFailed });
    expect(job!.status).toBe("ready");
    expect(onQueued).toHaveBeenCalledOnce();
    expect(onReady).toHaveBeenCalledOnce();
    expect(onFailed).not.toHaveBeenCalled();
    const bad = await result.current({ report: "lc", format: "csv", query: { q: "nothing matches this" } }, { onFailed });
    expect(bad).toBeNull();
    expect(onFailed).toHaveBeenCalledOnce();
  });

  it("feeds a KPI widget with the previous period for comparison", async () => {
    const { wrapper } = setup();
    const widget: DashboardWidget = { id: "w", kind: "kpi", title: null, report_key: "export-register", saved_view_id: null, filters: { invoice_date: { from: "2026-10-01", to: "2026-12-31" } }, measure: "fob_base", group_by: null, chart_kind: null, compare: "previous_period", size: "s" };
    const { result } = renderHook(() => useWidgetData(widget, null), { wrapper });
    await waitFor(() => expect(result.current.current.data).toBeDefined());
    await waitFor(() => expect(result.current.previous?.data).toBeDefined());
    expect(result.current.previous!.data!.applied_filters.invoice_date).toEqual({ from: "2026-07-01", to: "2026-09-30" });
  });
});

describe("live updates", () => {
  it("refetches reports when trade records change and lists when their own records do", () => {
    expect(reportKeysForEvent("shipment.updated")).toEqual([reportsKeys.data, ["reports", "summary"]]);
    expect(reportKeysForEvent("report_schedule.paused")).toEqual([["report-schedules"], reportsKeys.catalogue]);
    expect(reportKeysForEvent("dashboard.updated")).toEqual([["dashboards"]]);
    expect(reportKeysForEvent("party.updated")).toEqual([]);
    // Registered with F0's stream registry on import.
    const keys = keysForEvent({ id: "1", type: "invoice.paid", subject_type: "invoice", subject_id: "i1", payload: {} });
    expect(keys).toContainEqual(["reports", "data"]);
  });
});
