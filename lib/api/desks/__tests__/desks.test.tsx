import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError, setApiMode } from "@/lib/api/core";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetAutonomyMock } from "@/lib/api/autonomy/mock/state";
import { APPROVAL_IDS, approvalsApi, resetApprovalsMockV2 } from "@/lib/api/approvals";
import { INVOICE_IDS, SHIPMENT_IDS } from "@/lib/api/approvals/mock/fixtures";
import {
  attribution,
  budgetState,
  canPauseCase,
  canResumeCase,
  deskTotals,
  desksApi,
  httpDesksApi,
  itemTone,
  orderItems,
  planProgress,
  resetDesksMock,
  turnHeadline,
  unmetDependencies,
  useDeskCase,
  useDeskCases,
  useDesks,
  useNextSteps,
  usePauseCase,
  useResumeCase,
  useSetDeskMode,
  useWakeCase,
  wakeRefusal,
  type DeskCase,
  type OpenItem,
} from "../index";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

async function refusal(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error("expected a refusal");
}

beforeEach(() => {
  resetAutonomyMock();
  resetApprovalsMockV2();
  resetDesksMock();
  setApiMode("mock");
  setCurrentDemo(null);
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
  vi.unstubAllGlobals();
});

const NOW = Date.now();
const item = (o: Partial<OpenItem>): OpenItem => ({ id: "i", code: "c", title: "t", state: "open", due_at: null, depends_on: [], approval_id: null, task_id: null, scheduled_for: null, done_at: null, next_action: null, proposed_by_desk: false, decided_by_name: null, ...o });

describe("desk logic", () => {
  it("counts plan progress and orders what needs a person first", () => {
    const items = [item({ id: "a", state: "done" }), item({ id: "b", state: "scheduled" }), item({ id: "c", state: "waiting_for_you", due_at: new Date(NOW + 9e6).toISOString() }), item({ id: "d", state: "waiting_for_you", due_at: new Date(NOW + 1e6).toISOString() }), item({ id: "e", state: "blocked" })];
    expect(planProgress(items)).toMatchObject({ total: 5, done: 1, waiting: 2, scheduled: 1, blocked: 1, percent: 20 });
    expect(orderItems(items).map((i) => i.id)).toEqual(["d", "c", "e", "b", "a"]);
    expect(planProgress([]).percent).toBe(0);
  });
  it("tones items by state and deadline", () => {
    expect(itemTone(item({ state: "done" }), NOW)).toBe("ok");
    expect(itemTone(item({ state: "blocked" }), NOW)).toBe("block");
    expect(itemTone(item({ due_at: new Date(NOW - 1).toISOString() }), NOW)).toBe("block");
    expect(itemTone(item({ state: "waiting_for_you" }), NOW)).toBe("warn");
    expect(itemTone(item({ due_at: new Date(NOW + 3_600_000).toISOString() }), NOW)).toBe("warn");
    expect(itemTone(item({}), NOW)).toBe("neutral");
    const deps = [item({ id: "x", state: "done" }), item({ id: "y" })];
    expect(unmetDependencies(item({ depends_on: ["x", "y"] }), deps).map((i) => i.id)).toEqual(["y"]);
  });
  it("knows budgets, wake refusals, pause/resume and attribution", () => {
    expect(budgetState({ spent_usd_month: "0.50", budget_usd_month: "0.50" })).toMatchObject({ over: true, percent: 100 });
    expect(budgetState({ spent_usd_month: "0.41", budget_usd_month: "0.50" })).toMatchObject({ over: false, nearly: true, percent: 82 });
    expect(wakeRefusal({ status: "active", turns_today: 0 }, "off")).toBe("desk_off");
    expect(wakeRefusal({ status: "paused", turns_today: 0 }, "on")).toBe("paused");
    expect(wakeRefusal({ status: "active", turns_today: 12 }, "on")).toBe("turn_cap");
    expect(wakeRefusal({ status: "active", turns_today: 3 }, "shadow")).toBeNull();
    expect(canPauseCase({ status: "active" })).toBe(true);
    expect(canResumeCase({ status: "active" })).toBe(false);
    expect(attribution(item({ state: "done", proposed_by_desk: true, decided_by_name: "Priya Nair" }))).toEqual({ byDesk: true, approver: "Priya Nair" });
    expect(attribution(item({ state: "waiting_for_you" }))).toBeNull();
  });
});

describe("desks mock", () => {
  it("lists four desks with modes, counts and accuracy", async () => {
    const desks = await desksApi.desks();
    expect(desks.map((d) => d.key)).toEqual(["documentation", "logistics", "collections", "sales"]);
    expect(desks.find((d) => d.key === "sales")!.mode).toBe("shadow");
    const logistics = desks.find((d) => d.key === "logistics")!;
    expect(logistics.waiting_for_you).toBeGreaterThan(0);
    expect(logistics.paused_cases).toBe(1);
    expect(logistics.cases_over_budget).toBe(1);
    expect(logistics.accuracy?.n).toBeGreaterThan(0);
    expect(deskTotals(desks)).toMatchObject({ on: 3, shadow: 1, off: 0 });
  });
  it("filters cases and puts active ones with most waiting first", async () => {
    const page = await desksApi.cases({ desk: "logistics" });
    expect(page.items.every((c) => c.desk === "logistics")).toBe(true);
    expect(page.items[page.items.length - 1].status).toBe("paused");
    const bySubject = await desksApi.cases({ subject_id: SHIPMENT_IDS["EXP-0402"] });
    expect(bySubject.items.map((c) => c.subject_ref)).toContain("INV-26-0091");
  });
  it("approving a plan item's approval completes the step with attribution", async () => {
    setCurrentDemo("demo_ops");
    const [c] = (await desksApi.cases({ subject_id: SHIPMENT_IDS["EXP-0418"] })).items;
    await approvalsApi.approve(APPROVAL_IDS.blCorrection, { allow_similar: false });
    const after = await desksApi.getCase(c.id);
    const step = after.open_items.find((i) => i.approval_id === APPROVAL_IDS.blCorrection)!;
    expect(step).toMatchObject({ state: "done", proposed_by_desk: true, decided_by_name: "Priya Nair" });
    await approvalsApi.reject(APPROVAL_IDS.vgmWhatsapp, { reason: "Already sent" });
    const vgm = (await desksApi.cases({ subject_id: SHIPMENT_IDS["EXP-0422"] })).items[0].open_items.find((i) => i.code === "vgm_missing")!;
    expect(vgm).toMatchObject({ state: "open", approval_id: null });
  });
  it("pauses and resumes with the API's guards", async () => {
    const [c] = (await desksApi.cases({ desk: "documentation" })).items;
    const paused = await desksApi.pause(c.id, { ifMatch: `W/"${c.version}"` });
    expect(paused).toMatchObject({ status: "paused", paused_by_name: "Asha Mehta", next_wake_at: null });
    expect((await refusal(desksApi.pause(c.id))).code).toBe("case_not_active");
    expect((await refusal(desksApi.resume(c.id, { ifMatch: `W/"${c.version}"` }))).kind).toBe("precondition_failed");
    expect((await desksApi.resume(c.id)).status).toBe("active");
    setCurrentDemo("demo_viewer");
    expect((await refusal(desksApi.pause(c.id))).kind).toBe("forbidden");
  });
  it("runs a turn now, but not when the desk is off, the plan paused or the cap reached", async () => {
    const [c] = (await desksApi.cases({ desk: "documentation" })).items;
    const turn = await desksApi.wake(c.id);
    expect(turn).toMatchObject({ case_id: c.id, mode: "on" });
    expect(turn.trigger.kind).toBe("person");
    expect((await desksApi.caseTurns(c.id)).items[0].id).toBe(turn.id);
    const paused = (await desksApi.cases({ desk: "logistics", status: "paused" })).items[0];
    expect((await refusal(desksApi.wake(paused.id))).code).toBe("case_paused");
    await desksApi.setMode("documentation", "off");
    expect((await refusal(desksApi.wake(c.id))).code).toBe("ai_feature_disabled");
    expect((await desksApi.getCase(c.id)).id).toBe(c.id);
    await desksApi.setMode("documentation", "on");
    for (let i = (await desksApi.getCase(c.id)).turns_today; i < 12; i++) await desksApi.wake(c.id);
    expect((await refusal(desksApi.wake(c.id))).code).toBe("turn_cap");
  });
  it("shadow mode runs as a dry run", async () => {
    const [c] = (await desksApi.cases({ desk: "sales" })).items;
    const t = await desksApi.wake(c.id);
    expect(t.mode).toBe("shadow");
    expect(turnHeadline(t).kind).toBe("dry_run");
  });
  it("only admins switch desks", async () => {
    setCurrentDemo("demo_ops");
    expect((await refusal(desksApi.setMode("sales", "on"))).kind).toBe("forbidden");
  });
  it("serves next steps, the manual checklist when no desk plans", async () => {
    const ns = await desksApi.nextSteps("shipment", SHIPMENT_IDS["EXP-0419"]);
    expect(ns.ai_planning).toBe(true);
    expect(ns.items.every((i) => i.desk === "documentation")).toBe(true);
    await desksApi.setMode("documentation", "off");
    expect((await desksApi.nextSteps("shipment", SHIPMENT_IDS["EXP-0419"])).ai_planning).toBe(false);
  });
  it("http adapter uses the planned paths", async () => {
    setApiMode("http");
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response("{}", { status: 200 });
    });
    await httpDesksApi.cases({ desk: "sales" });
    await httpDesksApi.wake("c1");
    await httpDesksApi.nextSteps("requirement", "r1", "sales");
    await httpDesksApi.setMode("logistics", "shadow");
    expect(urls[0]).toContain("/api/v1/desk-cases?desk=sales");
    expect(urls[1]).toContain("/api/v1/desk-cases/c1/wake");
    expect(urls[2]).toContain("/api/v1/orders/requirements/r1/next-steps?desk=sales");
    expect(urls[3]).toContain("/api/v1/ai/features/logistics_desk");
  });
});

describe("desks hooks", () => {
  it("pause/resume optimistically, run now and switch modes", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ desks: useDesks(), cases: useDeskCases({ desk: "documentation" }), pause: usePauseCase(), resume: useResumeCase(), wake: useWakeCase(), mode: useSetDeskMode() }), { wrapper });
    await waitFor(() => expect(result.current.cases.items.length && result.current.desks.data).toBeTruthy());
    const c: DeskCase = result.current.cases.items[0];
    const { result: one } = renderHook(() => useDeskCase(c.id), { wrapper });
    await waitFor(() => expect(one.current.data).toBeDefined());
    await act(() => result.current.pause.mutateAsync(one.current.data!));
    await waitFor(() => expect(one.current.data?.status).toBe("paused"));
    await act(() => result.current.resume.mutateAsync(one.current.data!));
    await waitFor(() => expect(one.current.data?.status).toBe("active"));
    await act(() => result.current.wake.mutateAsync(c.id));
    await act(() => result.current.mode.mutateAsync({ desk: "sales", mode: "on" }));
    await waitFor(() => expect(result.current.desks.data?.find((d) => d.key === "sales")?.mode).toBe("on"));
  });
  it("loads a record's next steps", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useNextSteps("invoice", INVOICE_IDS["INV-26-0091"]), { wrapper });
    await waitFor(() => expect(result.current.data?.items.length).toBeGreaterThan(0));
  });
});
