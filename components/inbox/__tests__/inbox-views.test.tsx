import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FindProvider } from "@/components/search/find";
import { ToastProvider } from "@/components/ui/toast";
import { inboxApi, inboxKeys, resetInboxMock, useSetThreadStatus, type InboxList, type ThreadRow } from "@/lib/api/inbox/legacy";
import { threadsFixture, toRow } from "@/lib/api/inbox/legacy/fixtures";
import { matchesThreadSearch, searchThreads } from "../filter";
import { InboxScreen } from "../inbox-screen";
import { InboxBoard } from "../views";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
  usePathname: () => "/inbox",
}));

const rows = (): ThreadRow[] => threadsFixture().map(toRow);

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <FindProvider>{children}</FindProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
  return { client, wrapper };
}

beforeEach(() => {
  resetInboxMock();
  window.localStorage.clear();
  nav.search = "";
});
afterEach(() => vi.restoreAllMocks());

describe("thread search", () => {
  it("matches sender, subject and linked reference, every word", () => {
    const all = rows();
    expect(searchThreads(all, "bluewave").map((t) => t.id)).toEqual(["th-bl-0409", "th-wa-0418"]);
    expect(searchThreads(all, "exp-0421").map((t) => t.id)).toEqual(["th-bkg-0421"]);
    expect(searchThreads(all, "COA batch").map((t) => t.id)).toEqual(["th-coa-0415"]);
    expect(searchThreads(all, "new shipment draft").map((t) => t.id)).toEqual(["th-po-4500-2231"]);
    expect(searchThreads(all, "  ")).toHaveLength(6);
    expect(matchesThreadSearch(all[0], "rhein nothing")).toBe(false);
  });
});

describe("useSetThreadStatus", () => {
  async function primed() {
    const s = setup();
    await s.client.fetchQuery({ queryKey: inboxKeys.list("all"), queryFn: () => inboxApi.threads("all") });
    const statusOf = (id: string) => s.client.getQueryData<InboxList>(inboxKeys.list("all"))?.items.find((t) => t.id === id)?.status;
    return { ...s, statusOf };
  }

  it("moves the thread in the cache at once and keeps it after the server agrees", async () => {
    const { wrapper, statusOf } = await primed();
    let release!: () => void;
    const real = inboxApi.setStatus;
    vi.spyOn(inboxApi, "setStatus").mockImplementation((id, status) => new Promise((r) => (release = () => r(real(id, status)))));
    const { result } = renderHook(() => useSetThreadStatus(), { wrapper });
    let done!: Promise<unknown>;
    act(() => {
      done = result.current.mutateAsync({ id: "th-bl-0409", status: "done" });
    });
    await waitFor(() => expect(statusOf("th-bl-0409")).toBe("done"));
    await act(async () => {
      release();
      await done;
    });
    await waitFor(() => expect(statusOf("th-bl-0409")).toBe("done"));
  });

  it("puts the thread back when the server refuses", async () => {
    const { wrapper, statusOf } = await primed();
    let reject!: (e: Error) => void;
    vi.spyOn(inboxApi, "setStatus").mockImplementation(() => new Promise((_r, j) => (reject = j)));
    const { result } = renderHook(() => useSetThreadStatus(), { wrapper });
    let done!: Promise<unknown>;
    act(() => {
      done = result.current.mutateAsync({ id: "th-po-4500-2231", status: "waiting" }).catch((e: unknown) => e);
    });
    await waitFor(() => expect(statusOf("th-po-4500-2231")).toBe("waiting"));
    await act(async () => {
      reject(new Error("Nothing has been sent yet — draft a reply first"));
      await done;
    });
    expect(statusOf("th-po-4500-2231")).toBe("needs_action");
  });
});

describe("InboxBoard", () => {
  const col = (name: RegExp) => screen.getByRole("group", { name });
  const card = (text: string) => screen.getByText(text).closest("[aria-roledescription]") as HTMLElement;

  it("refuses to close the held phishing thread and says why", () => {
    const { wrapper: W } = setup();
    const spy = vi.spyOn(inboxApi, "setStatus");
    render(<W><InboxBoard rows={rows()} groupBy="status" now={Date.now()} /></W>);
    const c = card("Updated bank details for remittance");
    fireEvent.keyDown(c, { key: " " });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    fireEvent.keyDown(c, { key: " " });
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Held as possible fraud — mark it as fraud or verify the sender/).length).toBeGreaterThan(0);
    expect(within(col(/^Needs action/)).getByText("Updated bank details for remittance")).toBeInTheDocument();
  });

  it("refuses Waiting on them before any reply", () => {
    const { wrapper: W } = setup();
    render(<W><InboxBoard rows={rows()} groupBy="status" now={Date.now()} /></W>);
    const c = card("PO 4500-2231 · ethyl acetate for January");
    fireEvent.keyDown(c, { key: " " });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    fireEvent.keyDown(c, { key: " " });
    expect(screen.getAllByText("Nothing has been sent yet — draft a reply first").length).toBeGreaterThan(0);
  });

  it("moves a thread to Done through the API", async () => {
    const { wrapper: W } = setup();
    const spy = vi.spyOn(inboxApi, "setStatus");
    render(<W><InboxBoard rows={rows()} groupBy="status" now={Date.now()} /></W>);
    const c = card("RE: EXP-0409 BL draft v2");
    fireEvent.keyDown(c, { key: " " });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    fireEvent.keyDown(c, { key: " " });
    expect(within(col(/^Done/)).getByText("RE: EXP-0409 BL draft v2")).toBeInTheDocument();
    await waitFor(() => expect(spy).toHaveBeenCalledWith("th-bl-0409", "done"));
  });

  it("locks the channel grouping and says how to move threads", () => {
    const { wrapper: W } = setup();
    render(<W><InboxBoard rows={rows()} groupBy="channel" now={Date.now()} /></W>);
    expect(screen.getByText(/Group by status to move threads/)).toBeInTheDocument();
    expect(within(col(/^WhatsApp/)).getByText("Will submit DG declaration by 6 pm today")).toBeInTheDocument();
    expect(document.querySelector("[aria-roledescription]")).toBeNull();
  });
});

describe("InboxScreen", () => {
  it("filters every view with the search field and remembers the view", async () => {
    const { wrapper: W } = setup();
    render(<W><InboxScreen /></W>);
    const search = screen.getByRole("searchbox", { name: "Search threads" });
    expect(await screen.findByText("Booking confirmation 26MUN-118204")).toBeInTheDocument();
    await userEvent.type(search, "bluewave");
    await waitFor(() => expect(screen.queryByText("Booking confirmation 26MUN-118204")).toBeNull());
    expect(screen.getAllByText("RE: EXP-0409 BL draft v2").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("tab", { name: "Board" }));
    const board = await screen.findByRole("region", { name: "Threads by status" });
    expect(within(board).getByText("Will submit DG declaration by 6 pm today")).toBeInTheDocument();
    expect(within(board).queryByText("Updated bank details for remittance")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem("eximflow:view-pref:inbox") ?? "{}")).toMatchObject({ view: "board" });

    await userEvent.click(screen.getByRole("tab", { name: "Calendar" }));
    expect(await screen.findByRole("region", { name: "Messages and follow-ups" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Timeline" }));
    expect(await screen.findByRole("region", { name: "Threads over time" })).toBeInTheDocument();
  });
});
