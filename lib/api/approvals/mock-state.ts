/**
 * Compatibility path for code outside this module that still drives the pre-contract approvals mock
 * (correction requests from Document review, and that module's tests). A correction request is also proposed into
 * the Approvals 2.0 store with the same id, so `/approvals?id=` opens it in the new queue.
 */
import { createCorrectionRequestMock as createLegacy } from "./legacy/mock-state";
import type { CorrectionRequestInput } from "./legacy/types";
import { proposeMock } from "./mock/state";

export * from "./legacy/mock-state";

export function createCorrectionRequestMock(input: CorrectionRequestInput) {
  const legacy = createLegacy(input);
  const body = legacy.payload.kind === "message" ? legacy.payload : null;
  proposeMock({
    id: legacy.id,
    action_type: "request_amendment",
    action_label: "Request a correction",
    automation: "document_check",
    automation_name: "Document check",
    channel: "email",
    confidence: input.confidence.toFixed(4),
    decided_at: null,
    decided_by: null,
    decided_by_policy: false,
    edit_diff: null,
    expires_at: legacy.expires_at ?? null,
    final_payload: null,
    money: null,
    never_automatic: false,
    outbox_item_id: null,
    ai_run_id: null,
    payload: { subject: body?.subject ?? null, body: body?.body ?? "", attachments: [] },
    reasoning: { ...legacy.reasoning },
    recipient: { class_label: null, contacts: [], effective_class: "regular_forwarder", first_contact: false, party_id: null, party_name: input.recipient.name, recipient_class: "regular_forwarder" },
    reject_reason: null,
    risk_flags: [],
    risk_labels: [],
    route: "sent_by_person",
    route_reason: "sent_by_person",
    route_reason_label: "You sent it for approval",
    scan_findings: [],
    sent_by_person: true,
    subject_id: input.document_id,
    subject_type: "document",
    summary: legacy.title,
    target_system: null,
    desk: "documentation",
    subject_ref: input.shipment_ref,
  });
  return legacy;
}
