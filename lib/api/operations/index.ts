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
// Tasks use F0's contract (`/tasks`, the same operations F0's `lib/api/tasks` calls for a record's TasksPanel); this adds
// the cross-record lists TSK-01 needs (mine, team, overdue). notificationsApi runs on F0 shell's notifications mock.
export const tasksApi: TasksApi = byMode({ mock: tasksMock, http: tasksHttp });
export const notificationsApi: NotificationsApi = byMode({ mock: notificationsMock, http: notificationsHttp });

function registerMockOps(): void {
  // Don't replace a handler another module registered first for an operation this domain doesn't own.
  const def: typeof defineMockOp = (id, handler) => (hasMockOp(id) ? () => undefined : defineMockOp(id, handler));
  // Tasks: this store mirrors the backend's task rules and filters (assignee, status, due, overdue) across records, so it
  // replaces F0's per-record demo handlers: a record's TasksPanel and My tasks then read and write the same tasks.
  const own: typeof defineMockOp = (id, handler) => defineMockOp(id, handler);
  const o = operationsMock;
  const t = tasksMock;
  def("operations_summary", (i) => o.summary(i.query));
  def("activity_feed", (i) => o.activity(i.query));
  own("list_tasks", (i) => t.list(i.query));
  own("get_task", (i) => t.get(i.path!.task_id));
  own("create_task", (i) => t.create(i.body!, { idempotencyKey: i.idempotencyKey || undefined }));
  own("update_task", (i) => t.update(i.path!.task_id, i.body!, i.ifMatch ?? ""));
  own("archive_task", async (i) => {
    await t.archive(i.path!.task_id, i.ifMatch ?? "");
    return undefined;
  });
  own("restore_task", (i) => t.restore(i.path!.task_id));
  own("add_checklist_item", (i) => t.addItem(i.path!.task_id, i.body!, i.ifMatch ?? ""));
  own("update_checklist_item", (i) => t.updateItem(i.path!.task_id, i.path!.checklist_item_id, i.body!, i.ifMatch ?? ""));
  own("remove_checklist_item", (i) => t.removeItem(i.path!.task_id, i.path!.checklist_item_id, i.ifMatch ?? ""));
}

registerMockOps();
registerHomeStream();
