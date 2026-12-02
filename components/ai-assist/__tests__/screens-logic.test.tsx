import "@/components/ui/__tests__/helpers";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen, waitFor, act } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { resetMockGates, setMockWorkspaceAi } from "@/lib/api/me";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetMockExtendedFeatures, setMockExtendedFeature, useAnyAiFeature } from "@/lib/api/ai-admin";
import { diffValue, type PackChangeProposal } from "@/lib/api/regulatory-watch";
import { clock } from "../voice-notes/player";
import { DiffFull, DiffInline } from "../regulatory-watch/value";
import { serverFieldErrors } from "../skills/skills-screen";
import { apiErrorFrom } from "@/lib/api/core/errors";

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function W({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  setApiMode("mock");
  resetMockGates();
  resetMockExtendedFeatures();
  setCurrentDemo("demo_owner");
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
});

const base = { value_type: "percent", unit: "%", current_value: "1.20", proposed_value: "1.50" } as PackChangeProposal;

describe("regulatory watch values", () => {
  it("numeric change reads old → new with the exact delta", () => {
    render(<DiffInline p={base} diff={diffValue(base)} />);
    expect(screen.getByText("1.20%")).toBeTruthy();
    expect(screen.getByText("1.50%")).toBeTruthy();
    expect(screen.getByText(/\+0\.30, \+25\.0%/)).toBeTruthy();
  });

  it("months, money and lists", () => {
    const months = { ...base, value_type: "months", unit: "months", current_value: "9", proposed_value: "15" } as PackChangeProposal;
    render(<DiffFull p={months} diff={diffValue(months)} />);
    expect(screen.getByText("9 months")).toBeTruthy();
    expect(screen.getByText("15 months")).toBeTruthy();
    const list = { ...base, value_type: "list", unit: null, current_value: "Invoice\nPacking list", proposed_value: "Invoice\nPacking list\nPhytosanitary certificate" } as PackChangeProposal;
    render(<DiffInline p={list} diff={diffValue(list)} />);
    expect(screen.getByText("+ Phytosanitary certificate")).toBeTruthy();
    const money = { ...base, value_type: "money", unit: "USD", current_value: "2500", proposed_value: "3000" } as PackChangeProposal;
    render(<DiffInline p={money} diff={diffValue(money)} />);
    expect(screen.getByText("$3,000.00")).toBeTruthy();
  });
});

describe("voice clock", () => {
  it("formats minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(61_400)).toBe("1:01");
    expect(clock(600_000)).toBe("10:00");
  });
});

describe("useAnyAiFeature", () => {
  it("follows the workspace switch and the mock switch for features beyond the contract", async () => {
    const { result, rerender } = renderHook(() => useAnyAiFeature("voice_notes"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.enabled).toBe(true);
    act(() => setMockExtendedFeature("voice_notes", false));
    rerender();
    expect(result.current.enabled).toBe(false);
    expect(result.current.featureOn).toBe(false);
  });

  it("is off when the workspace's AI is off", async () => {
    setMockWorkspaceAi(false);
    const { result } = renderHook(() => useAnyAiFeature("external_agents"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.enabled).toBe(false);
    expect(result.current.workspace).toBe(false);
  });
});

describe("skill form errors from the server", () => {
  it("maps 422 paths and coded refusals onto fields", () => {
    const v = apiErrorFrom({ title: "Validation error", status: 422, detail: "x", errors: [{ loc: ["body", "version", "prompt_template"], msg: "Too short", type: "value_error" }] });
    expect(serverFieldErrors(v, "version.")).toEqual({ "version.prompt_template": "Too short" });
    const coded = apiErrorFrom({ title: "Bad request", status: 400, detail: "These aren't Purser tools: x.", details: { code: "unknown_tools", field: "tool_allowlist" } });
    expect(serverFieldErrors(coded, "version.")).toEqual({ "version.tool_allowlist": "These aren't Purser tools: x." });
    const name = apiErrorFrom({ title: "Conflict", status: 409, detail: "A skill with that name already exists.", details: { code: "name_taken", field: "name" } });
    expect(serverFieldErrors(name, "version.")).toEqual({ name: "A skill with that name already exists." });
  });
});
