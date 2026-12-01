/**
 * Registers the shipments mock behind the generic typed operations, so `callOp("get_shipment", …)` (search,
 * the command palette, other modules' links) answers from the same demo state as the shipments hooks.
 * Only operations this module owns are registered; foreign ones (tasks, messages, invoices…) stay with their
 * modules.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockShipmentsApi as m } from "./adapter";

let registered = false;

export function registerShipmentsMockOps(): void {
  if (registered) return;
  registered = true;
  const id = (p: { shipment_id: string }) => p.shipment_id;

  defineMockOp("list_shipments", ({ query }) => m.list(query ?? {}));
  defineMockOp("get_shipment", ({ path }) => m.get(id(path!)));
  defineMockOp("shipment_summary", ({ path }) => m.summary(id(path!)));
  defineMockOp("create_shipment", ({ body, idempotencyKey }) => m.create(body!, { idempotencyKey: idempotencyKey || undefined }));
  defineMockOp("update_shipment", ({ path, body, ifMatch }) => m.update(id(path!), body!, { ifMatch }));
  defineMockOp("transition_shipment", ({ path, body, ifMatch }) => m.transition(id(path!), body!, { ifMatch }));
  defineMockOp("list_track_changes", ({ path, query }) => m.trackChanges(id(path!), { track: query?.track ?? undefined }, { cursor: query?.cursor, limit: query?.limit ?? undefined }));
  defineMockOp("shipment_timeline", ({ path }) => m.timeline(id(path!)));
  defineMockOp("shipments_gantt", ({ query }) => m.gantt(query!.from, query!.to));
  defineMockOp("shipments_calendar", ({ query }) => m.calendar(query?.week ?? null));
  defineMockOp("shipments_map", () => m.map());

  defineMockOp("list_lines", ({ path }) => m.listLines(id(path!)));
  defineMockOp("get_line", ({ path }) => m.getLine(path!.shipment_id, path!.line_id));
  defineMockOp("add_line", ({ path, body, ifMatch }) => m.addLine(id(path!), body!, { ifMatch }));
  defineMockOp("update_line", ({ path, body, ifMatch }) => m.updateLine(path!.shipment_id, path!.line_id, body!, { ifMatch }));
  defineMockOp("remove_line", async ({ path, ifMatch }) => {
    await m.removeLine(path!.shipment_id, path!.line_id, { ifMatch });
    return undefined;
  });

  defineMockOp("list_milestones", ({ path }) => m.listMilestones(id(path!)));
  defineMockOp("record_milestone", ({ path, body, ifMatch }) => m.recordMilestone(id(path!), body!, { ifMatch }));
  defineMockOp("update_milestone", ({ path, body, ifMatch }) => m.updateMilestone(path!.shipment_id, path!.milestone_id, body!, { ifMatch }));
  defineMockOp("remove_milestone", async ({ path, ifMatch }) => {
    await m.removeMilestone(path!.shipment_id, path!.milestone_id, { ifMatch });
    return undefined;
  });
  defineMockOp("get_tracking", ({ path }) => m.tracking(id(path!)));
  defineMockOp("list_subscriptions", ({ path }) => m.listSubscriptions(id(path!)));
  defineMockOp("subscribe", ({ path, body }) => m.subscribe(id(path!), body!));
  defineMockOp("unsubscribe", ({ path }) => m.unsubscribe(path!.shipment_id, path!.subscription_id));

  defineMockOp("list_exceptions", ({ path }) => m.listExceptions(id(path!)));
  defineMockOp("get_exception", ({ path }) => m.getException(path!.shipment_id, path!.exception_id));
  defineMockOp("plan_exception", ({ path, body }) => m.planException(id(path!), body!));
  defineMockOp("choose_option", ({ path, body, ifMatch }) => m.chooseOption(path!.shipment_id, path!.exception_id, body!.option, { ifMatch }));

  defineMockOp("shipment_requirements", ({ path }) => m.requirements(id(path!)));
  defineMockOp("refresh_shipment_requirements", ({ path, ifMatch }) => m.refreshRequirements(id(path!), { ifMatch }));
  defineMockOp("waive_shipment_requirement", ({ path, body, ifMatch }) => m.waiveRequirement(path!.shipment_id, path!.document_type_code, body!.reason, { ifMatch }));
  defineMockOp("unwaive_shipment_requirement", ({ path, ifMatch }) => m.unwaiveRequirement(path!.shipment_id, path!.document_type_code, { ifMatch }));

  defineMockOp("list_quotes", ({ query }) =>
    query?.shipment_id ? m.listQuotes(query.shipment_id, { status: query.status ?? undefined }, { cursor: query.cursor, limit: query.limit ?? undefined }) : Promise.resolve({ items: [], next_cursor: null }),
  );
  defineMockOp("get_quote", ({ path }) => m.getQuote(path!.freight_quote_id));
  defineMockOp("create_quote", ({ body }) => m.createQuote(body!));
  defineMockOp("replace_quote", ({ path, body, ifMatch }) => m.replaceQuote(path!.freight_quote_id, body!, { ifMatch }));
  defineMockOp("confirm_quote", ({ path, ifMatch }) => m.confirmQuote(path!.freight_quote_id, { ifMatch }));
  defineMockOp("select_quote", ({ path, ifMatch }) => m.selectQuote(path!.freight_quote_id, { ifMatch }));
  defineMockOp("request_booking", ({ path, ifMatch }) => m.requestBooking(path!.freight_quote_id, { ifMatch }));
  defineMockOp("request_quotes", ({ body }) => m.requestQuotes(body!));
  defineMockOp("compare_quotes", ({ body }) => m.compareQuotes(body!));
  defineMockOp("parse_reply", ({ path, body }) => m.parseReply(path!.freight_quote_id, body!.message_id));
}
