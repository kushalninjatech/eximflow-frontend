/**
 * Live-update rules for shipment-ops (the defaults already refetch the shipment domain for every `shipment.*`
 * event). These add the derived data other domains show: drafted documents and their approvals, and the
 * messages an SI send creates.
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";

let registered = false;

export function registerShipmentOpsStream(): void {
  if (registered) return;
  registered = true;
  const documents = () => [["documents"], ["generated-documents"], ["approvals"]];
  registerStreamInvalidation("shipment.vgm_declared", documents);
  registerStreamInvalidation("shipment.packing_list_finalized", documents);
  registerStreamInvalidation("shipment.transport_document_", () => [["documents"]]);
  registerStreamInvalidation("document.generated", (e) => [...documents(), ...(e.subject_type === "shipment" && e.subject_id ? [["shipments"]] : [])]);
  registerStreamInvalidation("message.queued", () => [["messages"], ["outbox"], ["approvals"]]);
}
