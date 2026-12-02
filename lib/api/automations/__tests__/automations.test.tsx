import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { setApiMode } from "@/lib/api/core";
import { callOp } from "@/lib/api/core/ops";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetMockGates, setMockWorkspaceAi, useAiFeature } from "@/lib/api/me";
import { resetAutonomyMock } from "@/lib/api/autonomy/mock/state";
import { APPROVAL_IDS, approvalsApi, resetApprovalsMockV2 } from "@/lib/api/approvals";
import { automationViews, automationsApi, automationsSummary, byDesk, isAutomationKey, useAutomationViews, usePauseAll, usePauseAutomation } from "../index";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetAutonomyMock();
  resetApprovalsMockV2();
  resetMockGates();
  setApiMode("mock");
  setCurrentDemo(null);
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
  resetMockGates();
});

describe("automations mock", () => {
  it("lists every automation with its headline level = most permissive policy", async () => {
    const list = await automationsApi.list();
    expect(list.map((a) => a.key)).toHaveLength(9);
    const fu = list.find((a) => a.key === "follow_ups")!;
    expect(fu.level).toBe("act_then_tell");
    expect(fu.policies.length).toBeGreaterThanOrEqual(4);
    expect(list.find((a) => a.key === "document_check")!.level).toBe("always_ask");
    expect(fu.stats.pending).toBe(3);
    expect(Number(fu.stats.accuracy)).toBeGreaterThan(0.9);
    expect(await callOp("list_automations")).toHaveLength(9);
  });

  it("counts pending and decided live from approvals", async () => {
    const before = (await automationsApi.list()).find((a) => a.key === "follow_ups")!.stats;
    await approvalsApi.approve(APPROVAL_IDS.phyto, { allow_similar: false });
    const after = (await automationsApi.list()).find((a) => a.key === "follow_ups")!.stats;
    expect(after.pending).toBe(before.pending - 1);
    expect(after.decided).toBe(before.decided + 1);
  });
});

describe("automations logic", () => {
  it("joins switches, groups by desk and totals exactly", async () => {
    const list = await automationsApi.list();
    const features = { enabled: true, reason: "on", reason_label: "On", deployment_enabled: true, workspace_enabled: true, features: [{ key: "freight_quotes", name: "Freight quotes", description: "", enabled: false, reason: "feature_off_for_workspace", reason_label: "Freight quotes is off for this workspace", deployment_enabled: true, workspace_enabled: false, can_enable: true, manual: "Collect quotes by email and enter them.", updated_at: null, updated_by: null }] } as never;
    const views = automationViews(list, features);
    const fq = views.find((v) => v.automation.key === "freight_quotes")!;
    expect(fq).toMatchObject({ paused: true, pausedReason: "Freight quotes is off for this workspace", desk: "logistics", manual: "Collect quotes by email and enter them." });
    expect(views.find((v) => v.automation.key === "follow_ups")!.paused).toBe(false);
    const s = automationsSummary(views);
    expect(s.paused).toBe(1);
    expect(s.decided).toBe(list.reduce((n, a) => n + a.stats.decided, 0));
    expect(Number(s.accuracy)).toBeGreaterThan(0.8);
    expect(byDesk(views).map((g) => g.desk)).toEqual(["documentation", "logistics", "collections", "other"]);
    expect(isAutomationKey("purser")).toBe(true);
    expect(isAutomationKey("documentation_desk")).toBe(false);
  });
});

describe("automations hooks", () => {
  it("pausing an automation turns its AI switch off everywhere", async () => {
    setCurrentDemo("demo_owner");
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ views: useAutomationViews(), pause: usePauseAutomation(), gate: useAiFeature("follow_ups") }), { wrapper });
    await waitFor(() => expect(result.current.views.data && result.current.gate.enabled).toBeTruthy());
    await act(() => result.current.pause.mutateAsync({ key: "follow_ups", paused: true }));
    await waitFor(() => expect(result.current.gate.enabled).toBe(false));
    expect(result.current.views.data!.find((v) => v.automation.key === "follow_ups")!.paused).toBe(true);
    await act(() => result.current.pause.mutateAsync({ key: "follow_ups", paused: false }));
    await waitFor(() => expect(result.current.gate.enabled).toBe(true));
  });

  it("pause all turns the workspace switch off (admins only)", async () => {
    setCurrentDemo("demo_owner");
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ all: usePauseAll(), gate: useAiFeature("document_check") }), { wrapper });
    await waitFor(() => expect(result.current.gate.enabled).toBe(true));
    await act(() => result.current.all.mutateAsync(true));
    await waitFor(() => expect(result.current.gate.enabled).toBe(false));
    setCurrentDemo("demo_ops");
    await expect(automationsApi.setAllPaused(false)).rejects.toMatchObject({ kind: "forbidden" });
  });

  it("everything reads as paused when AI is off for the workspace", async () => {
    setMockWorkspaceAi(false);
    const { wrapper } = setup();
    const { result } = renderHook(() => useAutomationViews(), { wrapper });
    await waitFor(() => expect(result.current.data && result.current.features.data).toBeTruthy());
    expect(result.current.data!.every((v) => v.paused)).toBe(true);
  });
});
