import { beforeEach, describe, expect, it } from "vitest";
import { inboxApi, resetInboxMock } from "@/lib/api/inbox";
import { threadsFixture } from "@/lib/api/inbox/fixtures";
import { draftReplyBody } from "@/lib/api/inbox/reply";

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
