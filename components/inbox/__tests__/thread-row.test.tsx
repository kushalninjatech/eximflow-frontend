import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ThreadRowView } from "@/lib/api/inbox";
import { ThreadRow } from "../thread-row";

afterEach(() => cleanup());

const base: ThreadRowView = {
  id: "t1",
  channel: "email",
  from: "j.becker@rheinchemie.example",
  subject: "PO 4500-2231",
  preview: "Dear Asha, please find attached…",
  at: new Date(Date.now() - 3_600_000).toISOString(),
  unread: false,
  archived: false,
  held: false,
  risk: null,
  link: "linked",
  assignedTo: null,
  messageCount: 1,
  version: 1,
};

function row(over: Partial<ThreadRowView> = {}, linkLabel: string | null = "SO-26-0231") {
  const onOpen = vi.fn();
  render(
    <ul>
      <ThreadRow row={{ ...base, ...over }} active={false} focused={false} assignee={null} linkLabel={linkLabel} now={Date.now()} onOpen={onOpen} />
    </ul>,
  );
  return onOpen;
}

describe("ThreadRow", () => {
  it("names sender, subject and unread state, and opens on click", async () => {
    const onOpen = row({ unread: true });
    const button = screen.getByRole("button", { name: "j.becker@rheinchemie.example · PO 4500-2231 · Unread" });
    await userEvent.click(button);
    expect(onOpen).toHaveBeenCalled();
    expect(screen.getByText("SO-26-0231")).toBeInTheDocument();
  });

  it("a held conversation shows the Held chip instead of a risk chip and says so in its name", () => {
    row({ held: true, risk: { flag: "bank_detail_change", tone: "block" } as ThreadRowView["risk"] });
    expect(screen.getByRole("button", { name: /· Held$/ })).toBeInTheDocument();
    expect(screen.getByText("Held")).toBeInTheDocument();
  });

  it("an unlinked conversation asks to be linked", () => {
    row({ link: "needs_linking" }, null);
    expect(screen.getByText("Needs linking")).toBeInTheDocument();
  });

  it("shows the message count as a labelled badge only when there is more than one", () => {
    row({ messageCount: 3 });
    expect(screen.getByLabelText("3 messages")).toHaveTextContent("3");
    cleanup();
    row({ messageCount: 1 });
    expect(screen.queryByLabelText(/messages$/)).toBeNull();
  });
});
