/**
 * Inbox domain (INB-01..06): conversations by channel, thread detail, link, assign/archive/read, smart-inbox card,
 * AI reply drafts (into Approvals) and manual replies (through the outbox). One interface (`InboxApi`), two
 * adapters (`inboxHttp`, `inboxMock`) chosen per call by the API mode. Screens use `@/lib/api/inbox/hooks`.
 *
 * The pre-F0 Inbox screen still runs on `@/lib/api/inbox/legacy` until stage 2 rebuilds it on this module.
 */
import { defineMockOp, hasMockOp } from "@/lib/api/core";
import { byMode } from "@/lib/api/operations/mock-kit";
import type { InboxApi } from "./api";
import { inboxHttp } from "./http";
import { inboxMock } from "./mock";

export type { InboxApi, InboxWriteOpts } from "./api";
export type * from "./types";
export * from "./logic";
export { inboxHttp } from "./http";
export { inboxMock, resetInboxMock, mockDraftBody, OUR_DOMAINS } from "./mock";

export const inboxApi: InboxApi = byMode({ mock: inboxMock, http: inboxHttp });

function registerMockOps(): void {
  const m = inboxMock;
  const def: typeof defineMockOp = (id, handler) => (hasMockOp(id) ? () => undefined : defineMockOp(id, handler));
  def("list_threads", (i) => m.listThreads(i.query));
  def("get_thread", (i) => m.getThread(i.path!.thread_id));
  def("update_thread", (i) => m.updateThread(i.path!.thread_id, i.body!, i.ifMatch ?? ""));
  def("link_thread", (i) => m.linkThread(i.path!.thread_id, i.body!));
  def("thread_analysis", (i) => m.analysis(i.path!.thread_id));
  def("draft_reply", (i) => m.draftReply(i.path!.thread_id, i.body!));
  def("reply_to_thread", (i) => m.reply(i.path!.thread_id, i.body!, { idempotencyKey: i.idempotencyKey || undefined }));
  def("message_body", (i) => m.messageBody(i.path!.message_id));
  def("save_message_attachment", (i) => m.saveAttachment(i.path!.message_id, i.path!.attachment_id, i.body!));
}

registerMockOps();
