/**
 * Mock adapter for transport documents: one step at a time (409 illegal_transition), only notes and the issued
 * copy change after issue (409 transport_document_issued), printed-field edits reset an approved draft, bl_form
 * for BLs only, unique number per type on the shipment (409 transport_document_number_taken), issue needs a
 * number (422 number_required), release time not in the future.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockDelay as delay, versioned, type Versioned } from "@/lib/api/shipment-ops/adapter";
import { actorId, badRequest, conflict, invalid, notFound, requirePermission, unprocessable } from "@/lib/api/shipment-ops/errors";
import { listShipmentContexts, shipmentVersion } from "@/lib/api/shipment-ops/context";
import { newId } from "@/lib/api/shipment-ops/ids";
import { applied, opsOf, precondition, type OpsData } from "@/lib/api/shipment-ops/state";
import { AFTER_ISSUE_FIELDS, ISSUED, NON_CONTENT_FIELDS, STATUS_ORDER } from "./logic";
import type { TransportDocumentsApi } from "./api";
import type { TransportDocument, TransportDocumentStatus, TransportDocumentType } from "./types";

const TYPE_NAMES: Record<TransportDocumentType, string> = { BL: "Bill of lading", AWB: "Air waybill", CMR: "CMR consignment note", CIM: "CIM consignment note" };
const STATUS_LABELS: Record<TransportDocumentStatus, string> = { draft: "Draft received", draft_approved: "Draft approved", issued: "Issued", released: "Released" };
const HOUR = 3_600_000;

function labelled(t: TransportDocument): TransportDocument {
  return { ...t, document_type_name: TYPE_NAMES[t.document_type_code], status_label: STATUS_LABELS[t.status] };
}

function find(d: OpsData, id: string): TransportDocument {
  const t = d.transport.find((x) => x.id === id);
  if (!t) throw notFound("Transport document");
  return t;
}

function checkNumber(d: OpsData, type: TransportDocumentType, number: string | null | undefined, exceptId: string | null) {
  if (number && d.transport.some((t) => t.id !== exceptId && t.document_type_code === type && t.number === number)) {
    throw conflict("transport_document_number_taken", `This shipment already has a ${TYPE_NAMES[type].toLowerCase()} with number ${number}.`);
  }
}

function checkParty(id: string | null | undefined) {
  if (!id) return;
  const known = listShipmentContexts().some((s) => [s.shipper, s.consignee, s.notify, s.forwarder, s.carrier].some((p) => p?.id === id));
  if (!known) throw badRequest("Choose a party from master data.", "party_id");
}

function counts(b: { originals_count?: number | null; copies_count?: number | null; number?: string | null; place_of_issue?: string | null }) {
  const issues: { field: string; msg: string }[] = [];
  for (const k of ["originals_count", "copies_count"] as const) {
    const n = b[k];
    if (n !== null && n !== undefined && (n < 0 || n > 99)) issues.push({ field: k, msg: "Input should be between 0 and 99" });
  }
  if (b.number !== undefined && b.number !== null && (b.number.length < 1 || b.number.length > 64)) issues.push({ field: "number", msg: "String should have 1 to 64 characters" });
  if (issues.length) throw invalid(issues);
}

function move(t: TransportDocument, to: TransportDocumentStatus) {
  if (STATUS_ORDER.indexOf(to) !== STATUS_ORDER.indexOf(t.status) + 1) {
    throw conflict("illegal_transition", `A transport document can't go from ${STATUS_LABELS[t.status].toLowerCase()} to ${STATUS_LABELS[to].toLowerCase()}.`, { from: t.status, to });
  }
  t.status = to;
}

const touch = (t: TransportDocument) => {
  t.updated_at = new Date().toISOString();
};

function done(shipmentId: string, t: TransportDocument, event: string, before: string | null, payload: Record<string, unknown> = {}): Versioned<TransportDocument> {
  touch(t);
  const version = applied(shipmentId, `shipment.${event}`, { transport_document_id: t.id, document_type_code: t.document_type_code, number: t.number, from: before, to: t.status, ...payload }, t.id);
  return versioned(labelled(t), version);
}

export const mockTransportDocumentsApi: TransportDocumentsApi = {
  async list(shipmentId) {
    await delay();
    requirePermission("trade:read");
    return structuredClone(opsOf(shipmentId).transport.map(labelled).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  },

  async get(shipmentId, id) {
    await delay();
    requirePermission("trade:read");
    return structuredClone(labelled(find(opsOf(shipmentId), id)));
  },

  async create(shipmentId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const type = body.document_type_code ?? "BL";
    if (body.bl_form && type !== "BL") throw invalid([{ field: "bl_form", msg: "bl_form applies to bills of lading only." }]);
    counts(body);
    checkParty(body.issuer_id);
    const d = opsOf(s.id);
    if (body.booking_id && !d.bookings.some((b) => b.id === body.booking_id)) throw notFound("Booking");
    checkNumber(d, type, body.number, null);
    const now = new Date().toISOString();
    const t: TransportDocument = {
      id: newId("transportDocument"),
      shipment_id: s.id,
      booking_id: body.booking_id ?? d.bookings.find((b) => b.is_current)?.id ?? null,
      document_type_code: type,
      document_type_name: "",
      level: body.level ?? "master",
      status: "draft",
      status_label: "",
      number: body.number ?? null,
      bl_form: body.bl_form ?? null,
      freight_terms: body.freight_terms ?? s.freight_terms,
      originals_count: body.originals_count ?? null,
      copies_count: body.copies_count ?? null,
      issuer_id: body.issuer_id ?? null,
      place_of_issue: body.place_of_issue ?? null,
      issue_date: body.issue_date ?? null,
      issued_at: null,
      on_board_date: body.on_board_date ?? null,
      draft_received_at: body.draft_received_at ?? now,
      draft_document_id: body.draft_document_id ?? null,
      draft_approved_at: null,
      draft_approved_by: null,
      document_id: null,
      amendment_notes: body.amendment_notes ?? null,
      notes: body.notes ?? null,
      release_method: null,
      release_reference: null,
      released_at: null,
      released_to_id: null,
      created_at: now,
      updated_at: now,
    };
    d.transport.push(t);
    return done(s.id, t, "transport_document_recorded", null);
  },

  async update(shipmentId, id, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const t = find(d, id);
    const values = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Record<string, unknown>;
    if ("level" in values && values.level === null) throw invalid([{ field: "level", msg: "level can't be empty." }]);
    counts(values);
    if (ISSUED.has(t.status) && Object.keys(values).some((k) => !AFTER_ISSUE_FIELDS.has(k))) {
      throw conflict("transport_document_issued", "The transport document is issued: only its notes and issued copy can change.");
    }
    if (values.bl_form && t.document_type_code !== "BL") throw badRequest("bl_form applies to bills of lading only.", "bl_form");
    checkParty(values.issuer_id as string | null);
    if (values.booking_id && !d.bookings.some((b) => b.id === values.booking_id)) throw notFound("Booking");
    if ("number" in values) checkNumber(d, t.document_type_code, values.number as string | null, t.id);
    const changed = Object.keys(values).filter((k) => (t as Record<string, unknown>)[k] !== values[k]);
    if (!changed.length) return versioned(labelled(t), shipmentVersion(s.id));
    Object.assign(t, values);
    const reset = t.status === "draft_approved" && changed.some((k) => !NON_CONTENT_FIELDS.has(k));
    if (reset) Object.assign(t, { status: "draft", draft_approved_at: null, draft_approved_by: null });
    return done(s.id, t, "transport_document_updated", null, { fields: changed.sort(), ...(reset ? { approval_reset: true } : {}) });
  },

  async approveDraft(shipmentId, id, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const t = find(opsOf(s.id), id);
    const before = t.status;
    move(t, "draft_approved");
    Object.assign(t, { draft_approved_at: new Date().toISOString(), draft_approved_by: actorId() });
    return done(s.id, t, "transport_document_draft_approved", before);
  },

  async issue(shipmentId, id, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    if (!body.issue_date) throw invalid([{ field: "issue_date", msg: "Field required" }]);
    counts(body);
    const d = opsOf(s.id);
    const t = find(d, id);
    const before = t.status;
    move(t, "issued");
    const number = body.number ?? t.number;
    if (!number) {
      t.status = before;
      throw unprocessable("number_required", "Give the transport document's number to issue it.");
    }
    try {
      checkNumber(d, t.document_type_code, number, t.id);
    } catch (e) {
      t.status = before;
      throw e;
    }
    Object.assign(t, { number, issue_date: body.issue_date, issued_at: new Date().toISOString() });
    for (const k of ["place_of_issue", "on_board_date", "originals_count", "copies_count", "document_id"] as const) if (body[k] !== undefined && body[k] !== null) (t as Record<string, unknown>)[k] = body[k];
    return done(s.id, t, "transport_document_issued", before, { issue_date: t.issue_date, on_board_date: t.on_board_date });
  },

  async release(shipmentId, id, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    if (!body.method) throw invalid([{ field: "method", msg: "Field required" }]);
    const t = find(opsOf(s.id), id);
    const at = body.released_at ?? new Date().toISOString();
    if (new Date(at).getTime() > Date.now() + HOUR) throw badRequest("An actual time can't be in the future.", "released_at");
    checkParty(body.released_to_id);
    const before = t.status;
    move(t, "released");
    Object.assign(t, { released_at: at, release_method: body.method, release_reference: body.reference ?? null, released_to_id: body.released_to_id ?? null });
    return done(s.id, t, "transport_document_released", before, { method: body.method });
  },
};

let registered = false;

export function registerTransportDocumentMocks(): void {
  if (registered) return;
  registered = true;
  const m = mockTransportDocumentsApi;
  defineMockOp("list_transport_documents", ({ path }) => m.list(path!.shipment_id));
  defineMockOp("get_transport_document", ({ path }) => m.get(path!.shipment_id, path!.transport_document_id));
  defineMockOp("create_transport_document", async ({ path, body, ifMatch }) => (await m.create(path!.shipment_id, body!, { ifMatch })).data);
  defineMockOp("update_transport_document", async ({ path, body, ifMatch }) => (await m.update(path!.shipment_id, path!.transport_document_id, body!, { ifMatch })).data);
  defineMockOp("approve_transport_document_draft", async ({ path, ifMatch }) => (await m.approveDraft(path!.shipment_id, path!.transport_document_id, { ifMatch })).data);
  defineMockOp("issue_transport_document", async ({ path, body, ifMatch }) => (await m.issue(path!.shipment_id, path!.transport_document_id, body!, { ifMatch })).data);
  defineMockOp("release_transport_document", async ({ path, body, ifMatch }) => (await m.release(path!.shipment_id, path!.transport_document_id, body!, { ifMatch })).data);
}
