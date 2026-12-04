import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setApiMode } from "@/lib/api/core";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetApprovalsMockV2 } from "@/lib/api/approvals";
import { listApprovals } from "@/lib/api/approvals/mock/state";
import { resetAutonomyMock } from "@/lib/api/autonomy/mock/state";
import { resetMemoryMock } from "@/lib/api/memory";
import { resetMockGates } from "@/lib/api/me/mock";
import { groupQueue } from "@/lib/api/approvals/logic";
import { Providers } from "@/components/ui/__tests__/helpers";
import { useShortcutListener } from "@/components/shell/shortcuts";
import { ApprovalsScreen } from "../approvals-screen";
import { QueueGroups } from "../queue-list";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => "/approvals",
  useSearchParams: () => new URLSearchParams(""),
}));

beforeEach(() => {
  resetAutonomyMock();
  resetMemoryMock();
  resetApprovalsMockV2();
  resetMockGates();
  setApiMode("mock");
  setCurrentDemo("demo_owner");
  replace.mockReset();
});

function Screen() {
  useShortcutListener();
  return <ApprovalsScreen />;
}

const queueBox = () => screen.getByTestId("approval-queue");
const rows = () => Array.from(queueBox().querySelectorAll<HTMLElement>("[data-approval-row]"));

describe("AC1 approvals queue keyboard", () => {
  it("is one Tab stop; arrow keys, Home and End move focus between rows and Enter opens the row", () => {
    const items = listApprovals({ status: "pending" } as never).items;
    const groups = groupQueue(items, "urgency", Date.now());
    const ids = groups.flatMap((g) => g.items.map((a) => a.id));
    const onSelect = vi.fn();
    render(
      <Providers>
        <QueueGroups groups={groups} by="urgency" selectedId={ids[1]} onSelect={onSelect} now={Date.now()} aiOn />
      </Providers>,
    );
    const list = Array.from(document.querySelectorAll<HTMLElement>("[data-approval-row]"));
    expect(list.map((r) => r.getAttribute("data-approval-row"))).toEqual(ids);
    // Roving tab stop: only the selected row is in the Tab order.
    expect(list.filter((r) => r.tabIndex === 0)).toHaveLength(1);
    expect(list[1].tabIndex).toBe(0);

    list[1].focus();
    fireEvent.keyDown(list[1], { key: "ArrowDown" });
    expect(document.activeElement).toBe(list[2]);
    fireEvent.keyDown(list[2], { key: "ArrowUp" });
    fireEvent.keyDown(list[1], { key: "ArrowUp" });
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(list[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(list[0]);
    fireEvent.keyDown(list[0], { key: "End" });
    expect(document.activeElement).toBe(list.at(-1));
    fireEvent.keyDown(list.at(-1)!, { key: "Home" });
    expect(document.activeElement).toBe(list[0]);
    // The tab stop follows focus.
    expect(list[0].tabIndex).toBe(0);
    expect(list[1].tabIndex).toBe(-1);
    // Enter is the button's own click.
    fireEvent.click(list[0]);
    expect(onSelect).toHaveBeenCalledWith(ids[0]);
  });

  it("moves with J/K and approves with A, but ignores the keys while typing in a field", async () => {
    render(
      <Providers>
        <Screen />
      </Providers>,
    );
    await waitFor(() => expect(rows().length).toBeGreaterThan(2));
    const before = rows().map((r) => r.getAttribute("data-approval-row"));
    const current = () => queueBox().querySelector("[aria-current=true]")?.getAttribute("data-approval-row");
    expect(current()).toBe(before[0]);

    const search = document.createElement("input");
    document.body.appendChild(search);
    search.focus();
    fireEvent.keyDown(search, { key: "j" });
    fireEvent.keyDown(search, { key: "a" });
    expect(current()).toBe(before[0]);
    expect(rows().map((r) => r.getAttribute("data-approval-row"))).toEqual(before);
    search.remove();

    // Focus in the queue: J moves, A approves (the item leaves the queue).
    rows()[0].focus();
    fireEvent.keyDown(rows()[0], { key: "j" });
    expect(current()).toBe(before[1]);
    fireEvent.keyDown(rows()[1], { key: "k" });
    expect(current()).toBe(before[0]);
    await act(async () => {
      fireEvent.keyDown(rows()[0], { key: "a" });
    });
    await waitFor(() => expect(rows().map((r) => r.getAttribute("data-approval-row"))).not.toContain(before[0]));
  });

  it("opens the reject dialog with R, but not while typing in a field", async () => {
    render(
      <Providers>
        <Screen />
      </Providers>,
    );
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    rows()[0].focus();
    const ta = document.createElement("textarea");
    document.body.appendChild(ta);
    ta.focus();
    fireEvent.keyDown(ta, { key: "r" });
    expect(document.getElementById("reject-reason")).toBeNull();
    ta.remove();
    rows()[0].focus();
    fireEvent.keyDown(rows()[0], { key: "r" });
    await waitFor(() => expect(document.activeElement?.id).toBe("reject-reason"));
  });
});
