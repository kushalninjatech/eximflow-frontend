/** Receipts mock adapter over the shared money mock database, plus typed-operation handlers for mock mode. */
import { defineMockOp } from "@/lib/api/core/ops";
import { fileText, mocked, switchable } from "@/lib/api/payments/adapter";
import * as m from "@/lib/api/payments/mock";
import type { ReceiptsApi } from "./api";
import { receiptsHttp } from "./http";

export const receiptsMock: ReceiptsApi = {
  list: (q) => mocked(() => m.listPayments(q)),
  get: (id) => mocked(() => m.getPayment(id)),
  record: (body) => mocked(() => m.recordPayment(body)),
  suggestions: (id) => mocked(() => m.paymentSuggestions(id)),
  allocate: (id, body, version) => mocked(() => m.allocatePayment(id, body, version)),
  undoAllocation: (id, allocationId, version, reason) => mocked(() => m.undoAllocation(id, allocationId, reason, version)),
  importStatement: async (file, currency) => {
    const text = await fileText(file);
    return mocked(() => m.importStatement(text, currency));
  },
  suggestFromMessage: (messageId) => mocked(() => m.suggestPayment(messageId)),
};

export const receiptsApi: ReceiptsApi = switchable({ mock: receiptsMock, http: receiptsHttp });

let registered = false;

export function registerReceiptMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_payments", ({ query }) => mocked(() => m.listPayments(query)));
  defineMockOp("get_payment", ({ path }) => mocked(() => m.getPayment(path!.payment_id)));
  defineMockOp("record_payment", ({ body }) => mocked(() => m.recordPayment(body!)));
  defineMockOp("payment_suggestions", ({ path }) => mocked(() => m.paymentSuggestions(path!.payment_id)));
  defineMockOp("allocate_payment", ({ path, body, ifMatch }) => mocked(() => m.allocatePayment(path!.payment_id, body!, ifMatch)));
  defineMockOp("undo_allocation", ({ path, query, ifMatch }) => mocked(() => m.undoAllocation(path!.payment_id, path!.allocation_id, query?.reason, ifMatch)));
  defineMockOp("import_statement", async ({ form }) => {
    const file = form?.get("file");
    const currency = form?.get("currency");
    const text = file instanceof Blob ? await fileText(file) : String(file ?? "");
    return mocked(() => m.importStatement(text, typeof currency === "string" ? currency : null));
  });
  defineMockOp("suggest_payment", ({ path }) => mocked(() => m.suggestPayment(path!.message_id)));
}
