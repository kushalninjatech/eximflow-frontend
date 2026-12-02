import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOperationsMock, tasksApi } from "@/lib/api/operations";
import { uid } from "@/lib/api/operations/mock-kit";
import type { Task } from "@/lib/api/operations";
import { KeyHints } from "@/components/operations/shared";
import { TaskRow, dueTone } from "../task-row";

afterEach(() => cleanup());
beforeEach(() => resetOperationsMock());

const people = [{ id: uid("usr", 1), name: "Asha Mehta", canTrade: true }] as never;

async function task(n: number): Promise<Task> {
  return tasksApi.get(uid("tsk", n));
}

describe("TaskRow", () => {
  it("completes from the box without opening the task, and opens from the title", async () => {
    const t = await task(5);
    const onToggle = vi.fn();
    const onOpen = vi.fn();
    render(<TaskRow task={t} people={people} now={Date.now()} onToggle={onToggle} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("checkbox", { name: `Complete “${t.title}”` }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: t.title }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("read-only rows can't be completed or selected", async () => {
    const t = await task(5);
    render(<TaskRow task={t} people={people} now={Date.now()} readOnly selectable onToggle={vi.fn()} onOpen={vi.fn()} />);
    expect(screen.getByRole("checkbox", { name: `Complete “${t.title}”` })).toBeDisabled();
    expect(screen.queryByRole("checkbox", { name: `Select “${t.title}”` })).toBeNull();
  });

  it("wide rows carry due date and priority columns; compact rows (home tile) don't", async () => {
    const t = { ...(await task(5)), priority: "high" as const };
    const { container, rerender } = render(<TaskRow task={t} people={people} now={Date.now()} onToggle={vi.fn()} onOpen={vi.fn()} />);
    const row = container.querySelector(`[data-task-id="${t.id}"]`) as HTMLElement;
    expect(within(row).getByText("High")).toBeInTheDocument();
    rerender(<TaskRow task={t} people={people} now={Date.now()} compact onToggle={vi.fn()} onOpen={vi.fn()} />);
    expect(within(row).queryByText("High")).toBeNull();
    // The priority is still announced on the dot.
    expect(within(row).getByRole("img", { name: "High" })).toBeInTheDocument();
  });

  it("an unassigned task says so in the owner column", async () => {
    const t = { ...(await task(5)), assignee_user_id: null, assignee_type: null } as unknown as Task;
    render(<TaskRow task={t} people={people} now={Date.now()} onToggle={vi.fn()} onOpen={vi.fn()} />);
    expect(screen.getAllByText("Unassigned").length).toBeGreaterThan(0);
  });
});

describe("dueTone", () => {
  const now = Date.parse("2026-12-02T10:00:00Z");
  it("is block when overdue, warn within 48 h, neutral later or when closed", () => {
    expect(dueTone({ status: "open", due_at: "2026-12-02T09:00:00Z" }, now)).toBe("block");
    expect(dueTone({ status: "open", due_at: "2026-12-03T09:00:00Z" }, now)).toBe("warn");
    expect(dueTone({ status: "open", due_at: "2026-12-09T09:00:00Z" }, now)).toBe("neutral");
    expect(dueTone({ status: "done", due_at: "2026-12-01T09:00:00Z" }, now)).toBe("neutral");
    expect(dueTone({ status: "open", due_at: null }, now)).toBe("neutral");
  });
});

describe("KeyHints", () => {
  it("renders one key cap per key with its verb, as a labelled list", () => {
    render(<KeyHints label="Keyboard shortcuts" items={[["J K", "move"], ["X", "complete"]]} />);
    const list = screen.getByRole("list", { name: "Keyboard shortcuts" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].querySelectorAll("kbd")).toHaveLength(2);
    expect(items[0]).toHaveTextContent("move");
    expect(items[1]).toHaveTextContent("complete");
  });
});
