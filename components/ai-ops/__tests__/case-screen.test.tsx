import "@/components/ui/__tests__/helpers";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/components/ui/__tests__/helpers";
import { setApiMode } from "@/lib/api/core/config";
import { setCurrentDemo } from "@/lib/auth/demo";
import { caseRead, ID } from "@/lib/api/desks/__tests__/case-fixture";
import { CaseScreen } from "../desks/case-screen";
import { DeskScreen } from "../desks/desk-screen";

vi.mock("@/lib/api/me", async (orig) => ({ ...(await orig<typeof import("@/lib/api/me")>()), useAiEnabled: () => ({ loading: false, enabled: true, reason: null }) }));
vi.mock("../shared", async (orig) => ({ ...(await orig<typeof import("../shared")>()), useActor: () => ({ ready: true, id: "u", name: "Asha", role: "owner", permissions: ["trade:write"], limit: null }) }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" } });
const problem = (status: number, code: string, detail: string) => json({ title: detail, status, detail, code }, status);

beforeEach(() => {
  setApiMode("http");
  setCurrentDemo("demo_owner");
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
  vi.unstubAllGlobals();
});

function stub(route: (url: string, method: string) => Response | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | Request, init?: RequestInit) => {
      const u = typeof input === "string" ? input : input.url;
      return route(u, (init?.method ?? "GET").toUpperCase()) ?? json(/approvals|accuracy|runs|turns/.test(u) ? { items: [], next_cursor: null } : []);
    }),
  );
}

describe("AI-11 case screen on the real API (#46)", () => {
  it("ac5_shows_the_plan_done_steps_and_a_hidden_link_without_leaking", async () => {
    stub((u) => (u.endsWith(`/desk-cases/${ID}`) ? json(caseRead()) : u.includes("/turns") ? json({ items: [], next_cursor: null }) : null));
    render(<Providers><CaseScreen id={ID} /></Providers>);
    await waitFor(() => expect(screen.getAllByText("EXP-0418").length).toBeGreaterThan(0));
    expect(screen.getByText("Shipping instructions due")).toBeTruthy();
    expect(screen.getByText("Booking confirmed")).toBeTruthy();
    expect(screen.getByText("SO-0012")).toBeTruthy();
    expect(document.querySelector("[data-link-hidden]")).not.toBeNull();
  });

  it("ac2_a_412_on_pause_says_the_case_changed_and_refetches", async () => {
    let gets = 0;
    stub((u, m) => {
      if (m === "POST") return problem(412, "precondition_failed", "stale");
      if (u.endsWith(`/desk-cases/${ID}`)) {
        gets++;
        return json(caseRead());
      }
      return u.includes("/turns") ? json({ items: [], next_cursor: null }) : null;
    });
    render(<Providers><CaseScreen id={ID} /></Providers>);
    await waitFor(() => expect(screen.getByRole("button", { name: /Pause/ })).toBeTruthy());
    const before = gets;
    fireEvent.click(screen.getByRole("button", { name: /Pause/ }));
    await waitFor(() => expect(screen.getByText("This case changed — reload")).toBeTruthy());
    await waitFor(() => expect(gets).toBeGreaterThan(before));
  });

  it("ac3_wake_on_a_disabled_desk_shows_the_ai_off_message", async () => {
    stub((u, m) => {
      if (m === "POST") return problem(409, "ai_feature_disabled", "Logistics desk is off");
      if (u.endsWith(`/desk-cases/${ID}`)) return json(caseRead());
      return u.includes("/turns") ? json({ items: [], next_cursor: null }) : u.endsWith("/desks") ? json([{ key: "logistics", name: "Logistics", mode: "on" }]) : null;
    });
    render(<Providers><CaseScreen id={ID} /></Providers>);
    await waitFor(() => expect(screen.getByTestId("run-now")).toBeTruthy());
    fireEvent.click(screen.getByTestId("run-now"));
    await waitFor(() => expect(screen.getByText("Turn the desk on in AI settings to wake it")).toBeTruthy());
  });
});

describe("AI-03 empty case list in http mode (#46)", () => {
  it("ac4_explains_that_no_desk_is_running", async () => {
    stub((u) => (u.includes("/desk-cases") ? json({ items: [], next_cursor: null }) : null));
    render(<Providers><DeskScreen desk="logistics" /></Providers>);
    await waitFor(() => expect(screen.getByText("No desk is running yet.")).toBeTruthy());
  });
  it("ac4_says_the_desk_is_off_when_it_is", async () => {
    stub((u) => (u.includes("/desk-cases") ? json({ items: [], next_cursor: null }) : u.endsWith("/desks") ? json([{ key: "logistics", name: "Logistics", mode: "off", open_cases: 0, paused_cases: 0, waiting_for_you: 0, scheduled: 0, in_progress: 0, done_7d: 0, cases_over_budget: 0, spent_usd_month: "0", last_turn_at: null, accuracy: null, jobs: [], action_types: [], feature_key: "logistics_desk", mode_label: "" }]) : null));
    render(<Providers><DeskScreen desk="logistics" /></Providers>);
    await waitFor(() => expect(screen.getByText("This desk is off.")).toBeTruthy());
  });
});
