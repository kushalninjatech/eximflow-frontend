import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/core";
import { HELD_REASON, NO_REPLY_REASON, inboxApi, resetInboxMock, statusRefusal } from "@/lib/api/inbox/legacy";
import { threadsFixture } from "@/lib/api/inbox/legacy/fixtures";
import { draftReplyBody } from "@/lib/api/inbox/legacy/reply";

beforeEach(() => resetInboxMock());

describe("inbox mock adapter", () => {
  it("filters threads by channel and by needs-action", async () => {
    expect((await inboxApi.threads("all")).items).toHaveLength(6);
    const wa = await inboxApi.threads("whatsapp");
    expect(wa.items.map((t) => t.id)).toEqual(["th-wa-0418"]);
    const action = await inboxApi.threads("needs_action");
    expect(action.items.map((t) => t.id)).toEqual(["th-po-4500-2231", "th-bl-0409", "th-bank-0384"]);
    expect((await inboxApi.threads("email")).items.every((t) => t.channel === "email")).toBe(true);
  });

  it("marks a thread read once opened", async () => {
    expect((await inboxApi.threads("all")).items.find((t) => t.id === "th-bl-0409")?.unread).toBe(true);
    await inboxApi.thread("th-bl-0409");
    expect((await inboxApi.threads("all")).items.find((t) => t.id === "th-bl-0409")?.unread).toBe(false);
  });

  it("links a thread to a shipment or an order", async () => {
    const t = await inboxApi.link("th-po-4500-2231", { order_id: "PO-4500-2231" });
    expect(t.link).toMatchObject({ kind: "order", label: "PO 4500-2231" });
    const t2 = await inboxApi.link("th-po-4500-2231", { shipment_id: "EXP-0418" });
    expect(t2.link?.label).toBe("EXP-0418");
    await expect(inboxApi.link("th-po-4500-2231", { shipment_id: "EXP-9999" })).rejects.toThrow(/not found/);
  });

  it("drafts a reply into Approvals and never sends it", async () => {
    const res = await inboxApi.replyDraft("th-bl-0409", "");
    expect(res.approval_id).toMatch(/^apr-reply-bl-0409-/);
    const t = await inboxApi.thread("th-bl-0409");
    expect(t.drafts).toHaveLength(1);
    // no new outbound message: nothing left the company
    expect(t.messages.filter((m) => m.direction === "out")).toHaveLength(0);
  });

  it("refuses to draft replies on a held thread and marks it as fraud", async () => {
    await expect(inboxApi.replyDraft("th-bank-0384", "ok")).rejects.toThrow(/held/);
    const t = await inboxApi.markFraud("th-bank-0384");
    expect(t.security.status).toBe("fraud");
    expect(t.actions).toHaveLength(0);
    expect((await inboxApi.threads("all")).items.find((x) => x.id === "th-bank-0384")?.tag.label).toBe("Fraud · blocked");
  });

  it("searches link targets", async () => {
    const r = await inboxApi.linkTargets("busan");
    expect(r.map((x) => x.id)).toEqual(["EXP-0409"]);
  });
});

describe("draftReplyBody", () => {
  const [po, , wa] = threadsFixture();
  it("writes an email with greeting and sign-off", () => {
    const body = draftReplyBody(po, "confirm the PO and promise the PI by Friday");
    expect(body).toMatch(/^Dear Jonas,/);
    expect(body).toContain("Confirm the PO and promise the PI by Friday.");
    expect(body).toMatch(/Priya Kapoor\nMeridian Exports$/);
  });
  it("keeps WhatsApp short", () => {
    expect(draftReplyBody(wa, "")).toMatch(/^Hi Ravi, Thanks Ravi/);
  });
});

describe("thread status (Inbox board)", () => {
  it("seeds every thread with a status and lists needs-action by status", async () => {
    const rows = (await inboxApi.threads("all")).items;
    expect(Object.fromEntries(rows.map((r) => [r.id, r.status]))).toEqual({
      "th-po-4500-2231": "needs_action",
      "th-bl-0409": "needs_action",
      "th-wa-0418": "waiting",
      "th-coa-0415": "waiting",
      "th-bank-0384": "needs_action",
      "th-bkg-0421": "done",
    });
    await inboxApi.setStatus("th-bl-0409", "done");
    expect((await inboxApi.threads("needs_action")).items.map((t) => t.id)).toEqual(["th-po-4500-2231", "th-bank-0384"]);
  });

  it("derives first message, reply and security on the row", async () => {
    const rows = (await inboxApi.threads("all")).items;
    const coa = rows.find((r) => r.id === "th-coa-0415")!;
    expect(Date.parse(coa.first_at)).toBeLessThan(Date.parse(coa.last_at));
    expect(coa.has_reply).toBe(true);
    expect(coa.follow_up_at).not.toBeNull();
    const bank = rows.find((r) => r.id === "th-bank-0384")!;
    expect(bank).toMatchObject({ has_reply: false, security_status: "held" });
  });

  it("refuses to close a held thread until it is marked as fraud", async () => {
    const err = await inboxApi.setStatus("th-bank-0384", "done").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).message).toBe(HELD_REASON);
    await inboxApi.markFraud("th-bank-0384");
    const t = await inboxApi.setStatus("th-bank-0384", "done");
    expect(t.status).toBe("done");
  });

  it("refuses Waiting on them until a reply is drafted, and never sends one", async () => {
    const err = await inboxApi.setStatus("th-po-4500-2231", "waiting").catch((e: unknown) => e);
    expect((err as ApiError).status).toBe(422);
    expect((err as ApiError).message).toBe("Nothing has been sent yet — draft a reply first");
    await inboxApi.replyDraft("th-po-4500-2231", "confirm the PO");
    const t = await inboxApi.setStatus("th-po-4500-2231", "waiting");
    expect(t.status).toBe("waiting");
    expect(t.messages.filter((m) => m.direction === "out")).toHaveLength(0);
  });

  it("statusRefusal mirrors the server rules", () => {
    const row = { status: "needs_action" as const, has_reply: false, security_status: "clear" as const };
    expect(statusRefusal(row, "done")).toBeNull();
    expect(statusRefusal(row, "waiting")).toBe(NO_REPLY_REASON);
    expect(statusRefusal({ ...row, has_reply: true }, "waiting")).toBeNull();
    expect(statusRefusal({ ...row, security_status: "held" }, "done")).toBe(HELD_REASON);
    expect(statusRefusal({ ...row, security_status: "fraud" }, "done")).toBeNull();
  });

  it("remembers the chosen view", async () => {
    expect(await inboxApi.viewPreference()).toEqual({ view: "list", group_by: "status" });
    await inboxApi.saveViewPreference({ view: "board", group_by: "channel" });
    expect(await inboxApi.viewPreference()).toEqual({ view: "board", group_by: "channel" });
    window.localStorage.clear();
  });
});
