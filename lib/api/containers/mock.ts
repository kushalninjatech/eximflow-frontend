/**
 * Mock adapter for containers and contents: ISO 6346 number and size/type validation (422), one number per
 * shipment (409 container_exists), archived containers refuse writes (409 subject_archived), archive with
 * dependents (409 has_dependents), and the allocation rule (409 over_allocated, nothing applied).
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockDelay as delay, versioned, type Versioned } from "@/lib/api/shipment-ops/adapter";
import { conflict, invalid, notFound, requirePermission } from "@/lib/api/shipment-ops/errors";
import { shipmentContext, shipmentVersion } from "@/lib/api/shipment-ops/context";
import { newId } from "@/lib/api/shipment-ops/ids";
import { applied, containerRead, containersRead, currentVgm, opsOf, precondition, type ContainerRow, type OpsData } from "@/lib/api/shipment-ops/state";
import { describeContainerType, validateContainerNumber, validateContainerType } from "./iso6346";
import { overAllocation, validateContent } from "./logic";
import type { ContainersApi } from "./api";
import type { Container, ContainerContent, ContainerContentCreate, ContainerContentUpdate, ContainerCreateInput as ContainerCreate, ContainerUpdate } from "./types";

const NUMBER_COPY: Record<string, (c: { expected?: number; actual?: number }) => string> = {
  required: () => "Give the container number.",
  format: () => "A container number is 4 letters followed by 7 digits.",
  category: () => "The 4th letter of a container number must be U, J or Z.",
  check_digit: (c) => `The container number's check digit should be ${c.expected}, not ${c.actual}.`,
};
const TYPE_COPY: Record<string, (code: string) => string> = {
  required: () => "Give the container size/type.",
  type_format: () => "A container size/type code has 4 characters, like 22G1 or 45R1.",
  type_unknown: (code) => `Container size/type code ${code} is not recognised.`,
};

const blank = (v: unknown) => v === undefined || v === null || v === "";
const str = (v: string | number | null | undefined) => (blank(v) ? null : String(v));

/** The schema's validators on ContainerCreate / ContainerUpdate; returns the normalised values. */
function schemaChecks<T extends Partial<ContainerCreate>>(v: T): T {
  const issues: { field: string; msg: string }[] = [];
  const out = { ...v };
  if (!blank(v.container_number)) {
    const c = validateContainerNumber(v.container_number!);
    if (!c.ok) issues.push({ field: "container_number", msg: NUMBER_COPY[c.code](c) });
    else out.container_number = c.value;
  }
  if (!blank(v.size_type)) {
    const t = validateContainerType(v.size_type!);
    if (!t.ok) issues.push({ field: "size_type", msg: TYPE_COPY[t.code](t.value) });
    else out.size_type = t.type.code;
  }
  if (v.seal_numbers) {
    if (v.seal_numbers.length > 10) issues.push({ field: "seal_numbers", msg: "List should have at most 10 items" });
    v.seal_numbers.forEach((s, i) => {
      if (!s.trim() || s.length > 40) issues.push({ field: `seal_numbers.${i}`, msg: "A seal number has 1 to 40 characters." });
    });
  }
  for (const k of ["tare_weight", "cargo_weight", "vgm_weight"] as const) {
    const w = v[k];
    if (!blank(w) && !(Number(w) >= 0)) issues.push({ field: k, msg: "Input should be greater than or equal to 0" });
  }
  if (!blank(v.reefer_temp_c) && !(Number(v.reefer_temp_c) >= -70 && Number(v.reefer_temp_c) <= 40)) issues.push({ field: "reefer_temp_c", msg: "Reefer temperature is between -70 and 40 °C." });
  if (issues.length) throw invalid(issues);
  for (const k of ["tare_weight", "cargo_weight", "vgm_weight", "reefer_temp_c"] as const) if (k in out) (out as Record<string, unknown>)[k] = str(out[k] as string | null);
  return out;
}

function liveRow(d: OpsData, containerId: string): ContainerRow {
  const row = d.containers.find((c) => c.id === containerId);
  if (!row) throw notFound("Container");
  if (row.archived_at) throw conflict("subject_archived", "This container was removed from the shipment. Add it again instead.");
  return row;
}

/** Backend `_check_container`: one number per shipment, and the booking must be the shipment's. */
function checkContainer(d: OpsData, number: string | null | undefined, bookingId: string | null | undefined, exceptId: string | null) {
  if (number && d.containers.some((c) => !c.archived_at && c.id !== exceptId && c.container_number === number)) {
    throw conflict("container_exists", "This container is already on the shipment.");
  }
  if (bookingId && !d.bookings.some((b) => b.id === bookingId)) throw notFound("Booking");
}

/** Backend `check_allocation` for one line (throws 409 over_allocated). */
function checkAllocation(shipmentId: string, d: OpsData, lineId: string) {
  const line = shipmentContext(shipmentId).lines.find((l) => l.id === lineId);
  if (!line) return;
  const over = overAllocation(line, d.contents.filter((c) => c.shipment_line_id === lineId));
  if (over) {
    throw conflict("over_allocated", `Line ${over.line_no} has ${over.available} ${over.what} left to put in containers; this would put ${over.allocated} in.`, {
      line_no: over.line_no,
      what: over.what,
      available: over.available,
      allocated: over.allocated,
    });
  }
}

function contentChecks(v: Partial<ContainerContentCreate & ContainerContentUpdate>) {
  const e = validateContent(v);
  if (e.weight_unit === "weight_unit_required") throw invalid([{ field: "weight_unit", msg: "Give the weight unit (for example KGM) with the weights." }]);
  if (e.gross_weight === "gross_below_net") throw invalid([{ field: "gross_weight", msg: "Gross weight can't be less than net weight." }]);
  if (e.volume_unit === "volume_unit_required") throw invalid([{ field: "volume_unit", msg: "Give the volume unit (for example MTQ) with the volume." }]);
  const first = Object.entries(e)[0];
  if (first) throw invalid([{ field: first[0], msg: "Check this value." }]);
}

const ok = <T>(shipmentId: string, data: T, event: string | null, payload: Record<string, unknown> = {}, subjectId?: string): Versioned<T> =>
  versioned(data, event ? applied(shipmentId, event, payload, subjectId) : shipmentVersion(shipmentId));

export const mockContainersApi: ContainersApi = {
  async list(shipmentId) {
    await delay();
    requirePermission("trade:read");
    return containersRead(opsOf(shipmentId));
  },

  async create(shipmentId, body: ContainerCreate, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const v = schemaChecks(body);
    const d = opsOf(s.id);
    checkContainer(d, v.container_number, v.booking_id, null);
    const type = describeContainerType(v.size_type);
    const row: ContainerRow = {
      id: newId("container"),
      shipment_id: s.id,
      booking_id: v.booking_id ?? d.bookings.find((b) => b.is_current)?.id ?? null,
      container_number: v.container_number ?? null,
      size_type: v.size_type ?? null,
      seal_numbers: (v.seal_numbers ?? []).map((x) => x.trim()),
      tare_weight: str(v.tare_weight),
      cargo_weight: str(v.cargo_weight),
      weight_unit: v.weight_unit ?? (v.tare_weight || v.cargo_weight ? "KGM" : null),
      is_reefer: v.is_reefer ?? type?.isReefer ?? false,
      reefer_temp_c: str(v.reefer_temp_c),
      vgm_method: v.vgm_method ?? null,
      vgm_weight: str(v.vgm_weight),
      vgm_submitted_at: v.vgm_submitted_at ?? null,
      archived_at: null,
    };
    d.containers.push(row);
    return ok(s.id, containerRead(d, row), "shipment.container_added", { container_id: row.id, container_number: row.container_number }, row.id);
  },

  async update(shipmentId, containerId, body: ContainerUpdate, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const row = liveRow(d, containerId);
    const v = schemaChecks(Object.fromEntries(Object.entries(body).filter(([, x]) => x !== undefined)) as ContainerUpdate & Partial<ContainerCreate>);
    checkContainer(d, v.container_number, v.booking_id, row.id);
    const changed = Object.keys(v).filter((k) => JSON.stringify((row as Record<string, unknown>)[k]) !== JSON.stringify((v as Record<string, unknown>)[k]));
    if (!changed.length) return ok(s.id, containerRead(d, row), null);
    Object.assign(row, v);
    return ok(s.id, containerRead(d, row), "shipment.container_updated", { container_id: row.id, fields: changed.sort() }, row.id);
  },

  async archive(shipmentId, containerId, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const row = liveRow(d, containerId);
    const dependents: { subject_type: string; label: string; count: number; refs: string[] }[] = [];
    const contents = d.contents.filter((c) => c.container_id === row.id).length;
    if (contents) dependents.push({ subject_type: "container_content", label: "Cargo in the container", count: contents, refs: [] });
    const packages = d.packing?.rows.filter((r) => r.container_id === row.id).length ?? 0;
    if (packages) dependents.push({ subject_type: "packing_list_package", label: "Packing-list packages", count: packages, refs: [] });
    const vgm = currentVgm(d, row.id);
    if (vgm?.submitted_at) dependents.push({ subject_type: "vgm_declaration", label: "VGM declaration", count: 1, refs: vgm.doc_number ? [vgm.doc_number] : [] });
    if (dependents.length) throw conflict("has_dependents", "This container still holds cargo, packing-list packages or a VGM declaration. Take them out first.", { dependents });
    const now = new Date().toISOString();
    if (vgm) Object.assign(vgm, { is_current: false, superseded_at: now });
    row.archived_at = now;
    return ok(s.id, null, "shipment.container_archived", { container_id: row.id, container_number: row.container_number }, row.id);
  },

  async addContent(shipmentId, containerId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const row = liveRow(d, containerId);
    if (!s.lines.some((l) => l.id === body.shipment_line_id)) throw notFound("Cargo line");
    if (!Number.isInteger(body.packages_count) || body.packages_count < 0 || body.packages_count > 1_000_000) throw invalid([{ field: "packages_count", msg: "Input should be between 0 and 1000000" }]);
    contentChecks(body);
    const content: ContainerContent = {
      id: newId("content"),
      container_id: row.id,
      shipment_line_id: body.shipment_line_id,
      packages_count: body.packages_count,
      net_weight: str(body.net_weight),
      gross_weight: str(body.gross_weight),
      weight_unit: body.weight_unit ?? null,
      volume: str(body.volume),
      volume_unit: body.volume_unit ?? null,
    };
    d.contents.push(content);
    try {
      checkAllocation(s.id, d, content.shipment_line_id);
    } catch (e) {
      d.contents = d.contents.filter((c) => c.id !== content.id);
      throw e;
    }
    return ok(s.id, containerRead(d, row), "shipment.container_content_added", { container_id: row.id, line_id: content.shipment_line_id }, content.id);
  },

  async updateContent(shipmentId, containerId, contentId, body: ContainerContentUpdate, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const content = d.contents.find((c) => c.id === contentId);
    if (!content || content.container_id !== containerId) throw notFound("Cargo in the container");
    liveRow(d, content.container_id);
    const values = Object.fromEntries(Object.entries(body).filter(([, x]) => x !== undefined)) as ContainerContentUpdate;
    if (values.container_id) liveRow(d, values.container_id);
    const before = { ...content };
    const next: ContainerContent = { ...content, ...values, container_id: values.container_id ?? content.container_id } as ContainerContent;
    for (const k of ["net_weight", "gross_weight", "volume"] as const) next[k] = str(next[k]);
    contentChecks(next);
    const changed = (Object.keys(values) as (keyof ContainerContent)[]).filter((k) => before[k] !== next[k]);
    if (!changed.length) return ok(s.id, containerRead(d, liveRow(d, content.container_id)), null);
    Object.assign(content, next);
    try {
      checkAllocation(s.id, d, content.shipment_line_id);
    } catch (e) {
      Object.assign(content, before);
      throw e;
    }
    return ok(s.id, containerRead(d, liveRow(d, content.container_id)), "shipment.container_content_updated", { content_id: content.id, container_id: content.container_id, line_id: content.shipment_line_id, fields: changed.map(String).sort() }, content.container_id);
  },

  async removeContent(shipmentId, containerId, contentId, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const content = d.contents.find((c) => c.id === contentId);
    if (!content || content.container_id !== containerId) throw notFound("Cargo in the container");
    liveRow(d, content.container_id);
    d.contents = d.contents.filter((c) => c.id !== contentId);
    return ok(s.id, null, "shipment.container_content_removed", { content_id: contentId, container_id: containerId, line_id: content.shipment_line_id, packages_count: content.packages_count }, containerId);
  },
};

let registered = false;

export function registerContainerMocks(): void {
  if (registered) return;
  registered = true;
  const m = mockContainersApi;
  defineMockOp("list_containers", ({ path }) => m.list(path!.shipment_id));
  defineMockOp("add_container", async ({ path, body, ifMatch }) => (await m.create(path!.shipment_id, body!, { ifMatch })).data);
  defineMockOp("update_container", async ({ path, body, ifMatch }) => (await m.update(path!.shipment_id, path!.container_id, body!, { ifMatch })).data);
  defineMockOp("archive_container", async ({ path, ifMatch }) => {
    await m.archive(path!.shipment_id, path!.container_id, { ifMatch });
    return undefined;
  });
  defineMockOp("add_container_content", async ({ path, body, ifMatch }) => (await m.addContent(path!.shipment_id, path!.container_id, body!, { ifMatch })).data);
  defineMockOp("update_container_content", async ({ path, body, ifMatch }) => (await m.updateContent(path!.shipment_id, path!.container_id, path!.content_id, body!, { ifMatch })).data);
  defineMockOp("remove_container_content", async ({ path, ifMatch }) => {
    await m.removeContent(path!.shipment_id, path!.container_id, path!.content_id, { ifMatch });
    return undefined;
  });
}

export type { Container };
