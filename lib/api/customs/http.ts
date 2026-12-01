/** Customs over the typed operations (real paths and schema types from openapi.json). */
import { etagFor } from "@/lib/api/core/etag";
import { callOp } from "@/lib/api/core/ops";
import type { CustomsApi } from "./api";

const path = (customs_declaration_id: string) => ({ customs_declaration_id });

export const customsHttp: CustomsApi = {
  declarationTypes: (query) => callOp("list_customs_declaration_types", { query }),
  list: (query) => callOp("list_customs_declarations", { query }),
  get: (id) => callOp("get_customs_declaration", { path: path(id) }),
  create: (body, opts) => callOp("create_customs_declaration", { body, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, version) => callOp("update_customs_declaration", { path: path(id), body, ifMatch: etagFor(version) }),
  addEvent: (id, body, opts) => callOp("add_customs_declaration_event", { path: path(id), body, idempotencyKey: opts?.idempotencyKey }),
  cancel: (id, reason, version) => callOp("transition_customs_declaration", { path: path(id), body: { to: "cancelled", reason }, ifMatch: etagFor(version) }),
  job: (shipment_id) => callOp("get_customs_job", { path: { shipment_id } }),
  saveJob: (shipment_id, body, version) => callOp("put_customs_job", { path: { shipment_id }, body, ifMatch: etagFor(version) }),
  addChecklist: (shipment_id, upload, opts) => {
    const form = new FormData();
    if (upload.file) form.append("file", upload.file, upload.fileName ?? (upload.file instanceof File ? upload.file.name : "checklist.pdf"));
    if (upload.document_id) form.append("document_id", upload.document_id);
    if (upload.note) form.append("note", upload.note);
    return callOp("add_customs_checklist", { path: { shipment_id }, form, idempotencyKey: opts?.idempotencyKey });
  },
  decideChecklist: (shipment_id, version_no, body, opts) =>
    callOp("decide_customs_checklist", { path: { shipment_id, version_no }, body, idempotencyKey: opts?.idempotencyKey }),
};
