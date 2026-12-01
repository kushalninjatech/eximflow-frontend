/**
 * Home and work domain (group C): operations home, activity, my tasks, notifications page, deadlines calendar and
 * playbooks. Each API is one interface with two adapters (mock, http) chosen per call by the API mode; screens use
 * `@/lib/api/operations/hooks`. The pre-F0 Operations screen still runs on `./legacy` until stage 2 rebuilds HOM-01.
 */
import { defineMockOp, hasMockOp } from "@/lib/api/core";
import { byMode } from "./mock-kit";
import type { NotificationsApi, OperationsApi, TasksApi } from "./api";
import { notificationsHttp, operationsHttp, tasksHttp } from "./http";
import { notificationsMock, operationsMock, tasksMock } from "./mock";
import { registerHomeStream } from "./stream";

export type { CreateOpts, NotificationsApi, OperationsApi, TasksApi } from "./api";
export type * from "./types";
export * from "./logic";
export * from "./decimal";
export { notificationsHttp, operationsHttp, tasksHttp } from "./http";
export { notificationsMock, operationsMock, tasksMock, resetOperationsMock, pushMockNotification, MAX_CHECKLIST_ITEMS } from "./mock";
export { HOME_STREAM_RULES, homeKeysForEvent, registerHomeStream } from "./stream";
export { MOCK_MEMBERS, MOCK_ME_ID, mockSession } from "./mock-kit";

export const operationsApi: OperationsApi = byMode({ mock: operationsMock, http: operationsHttp });
// F0-STANDIN: replace tasksApi / notificationsApi with F0's tasks and notifications APIs when they land.
export const tasksApi: TasksApi = byMode({ mock: tasksMock, http: tasksHttp });
export const notificationsApi: NotificationsApi = byMode({ mock: notificationsMock, http: notificationsHttp });

function registerMockOps(): void {
  // Don't replace a handler F0 (or another module) registered first for a shared operation (tasks, notifications).
  const def: typeof defineMockOp = (id, handler) => (hasMockOp(id) ? () => undefined : defineMockOp(id, handler));
  const o = operationsMock;
  const t = tasksMock;
  const n = notificationsMock;
  def("operations_summary", (i) => o.summary(i.query));
  def("activity_feed", (i) => o.activity(i.query));
  def("list_tasks", (i) => t.list(i.query));
  def("get_task", (i) => t.get(i.path!.task_id));
  def("create_task", (i) => t.create(i.body!, { idempotencyKey: i.idempotencyKey || undefined }));
  def("update_task", (i) => t.update(i.path!.task_id, i.body!, i.ifMatch ?? ""));
  def("archive_task", async (i) => {
    await t.archive(i.path!.task_id, i.ifMatch ?? "");
    return undefined;
  });
  def("restore_task", (i) => t.restore(i.path!.task_id));
  def("add_checklist_item", (i) => t.addItem(i.path!.task_id, i.body!, i.ifMatch ?? ""));
  def("update_checklist_item", (i) => t.updateItem(i.path!.task_id, i.path!.checklist_item_id, i.body!, i.ifMatch ?? ""));
  def("remove_checklist_item", (i) => t.removeItem(i.path!.task_id, i.path!.checklist_item_id, i.ifMatch ?? ""));
  def("list_notifications", (i) => n.list(i.query));
  def("mark_notification_read", (i) => n.markRead(i.path!.notification_id));
  def("mark_all_notifications_read", () => n.markAllRead());
}

registerMockOps();
registerHomeStream();
