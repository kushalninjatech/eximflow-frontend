/** Receipts over the typed operations (real paths and schema types from openapi.json). */
import { callOp } from "@/lib/api/core/ops";
import { etagFor } from "@/lib/api/core/etag";
import type { ReceiptsApi } from "./api";

const path = (payment_id: string) => ({ payment_id });

export const receiptsHttp: ReceiptsApi = {
  list: (query) => callOp("list_payments", { query }),
  get: (id) => callOp("get_payment", { path: path(id) }),
  record: (body, opts) => callOp("record_payment", { body, idempotencyKey: opts?.idempotencyKey }),
  suggestions: (id) => callOp("payment_suggestions", { path: path(id) }),
  allocate: (id, body, version, opts) =>
    callOp("allocate_payment", { path: path(id), body, ifMatch: version === undefined ? undefined : etagFor(version), idempotencyKey: opts?.idempotencyKey }),
  undoAllocation: (id, allocationId, version, reason) =>
    callOp("undo_allocation", { path: { payment_id: id, allocation_id: allocationId }, query: { reason: reason || undefined }, ifMatch: etagFor(version) }),
  importStatement: (file, currency, opts) => {
    const form = new FormData();
    form.append("file", file);
    if (currency) form.append("currency", currency);
    return callOp("import_statement", { form, idempotencyKey: opts?.idempotencyKey });
  },
  suggestFromMessage: (messageId) => callOp("suggest_payment", { path: { message_id: messageId } }),
};
