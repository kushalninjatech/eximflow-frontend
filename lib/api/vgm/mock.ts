/**
 * Mock adapter for VGM: the schema's and service's checks (method 1 needs the weighed VGM, the approval
 * reference belongs to method 2, no future times), the backend's computation (`computeVgm`, 422 with its codes),
 * superseding the current declaration, drafting the VGM document (with its approval) and updating the container.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockDelay as delay, versioned } from "@/lib/api/shipment-ops/adapter";
import { badRequest, conflict, invalid, notFound, requirePermission, unprocessable } from "@/lib/api/shipment-ops/errors";
import { newId } from "@/lib/api/shipment-ops/ids";
import { inUnit } from "@/lib/api/shipment-ops/units";
import { add, fixed, plain } from "@/lib/api/shipment-ops/decimal";
import { applied, currentVgm, draftDocument, opsOf, precondition, vgmSubmitted } from "@/lib/api/shipment-ops/state";
import { computeVgm, contentsGross, VgmError } from "./logic";
import type { VgmApi } from "./api";
import type { VgmDeclaration } from "./types";

const HOUR = 3_600_000;
const blank = (v: unknown) => v === undefined || v === null || v === "";
const str = (v: string | number | null | undefined) => (blank(v) ? null : String(v));
/** Masses as the API returns them (Numeric(18, 4)). */
const f4 = (v: string | null) => (v === null ? null : fixed(v, 4));

export const mockVgmApi: VgmApi = {
  async declare(shipmentId, containerId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const d = opsOf(s.id);
    const container = d.containers.find((c) => c.id === containerId);
    if (!container) throw notFound("Container");
    if (container.archived_at) throw conflict("subject_archived", "This container was removed from the shipment. Add it again instead.");
    const issues: { field: string; msg: string }[] = [];
    if (body.method === "method_1" && blank(body.verified_gross_mass)) issues.push({ field: "verified_gross_mass", msg: "Method 1: give the weighed verified gross mass." });
    if (body.method === "method_1" && !blank(body.method_approval_reference)) issues.push({ field: "method_approval_reference", msg: "The method approval reference belongs to method 2." });
    if (!body.signatory?.name || body.signatory.name.trim().length < 2) issues.push({ field: "signatory.name", msg: "String should have at least 2 characters" });
    for (const k of ["verified_gross_mass", "tare_mass", "cargo_mass", "max_gross_mass"] as const) if (!blank(body[k]) && !(Number(body[k]) > 0)) issues.push({ field: k, msg: "Input should be greater than 0" });
    if (!blank(body.packing_mass) && !(Number(body.packing_mass) >= 0)) issues.push({ field: "packing_mass", msg: "Input should be greater than or equal to 0" });
    if (issues.length) throw invalid(issues);
    if (!container.container_number) throw conflict("container_number_required", "Give the container its number before declaring its VGM.");
    const now = Date.now();
    for (const k of ["weighed_at", "signed_at", "submitted_at"] as const) {
      const at = body[k];
      if (at && new Date(at).getTime() > now + HOUR) throw badRequest("An actual time can't be in the future.", k);
    }
    const unit = body.mass_unit ?? "KGM";
    let result;
    try {
      result = computeVgm({
        method: body.method,
        unit,
        verified_gross_mass: str(body.verified_gross_mass),
        tare_mass: str(body.tare_mass),
        cargo_mass: str(body.cargo_mass),
        packing_mass: str(body.packing_mass),
        max_gross_mass: str(body.max_gross_mass),
        container_tare: inUnit(container.tare_weight, container.weight_unit, unit),
        contents_gross: contentsGross(d.contents.filter((c) => c.container_id === container.id), unit),
      });
    } catch (e) {
      if (e instanceof VgmError) throw unprocessable(e.code, e.message, e.data);
      throw e;
    }
    const nowIso = new Date(now).toISOString();
    const current = currentVgm(d, container.id);
    if (current) Object.assign(current, { is_current: false, superseded_at: nowIso });
    const doc = draftDocument(s.id, "VGM", container.id);
    const declaration: VgmDeclaration = {
      id: newId("vgm"),
      shipment_id: s.id,
      container_id: container.id,
      container_number: container.container_number,
      is_current: true,
      method: body.method,
      mass_unit: unit,
      verified_gross_mass: f4(result.verified_gross_mass)!,
      tare_mass: f4(result.tare_mass),
      cargo_mass: f4(result.cargo_mass),
      packing_mass: f4(result.packing_mass),
      max_gross_mass: f4(str(body.max_gross_mass)),
      method_approval_reference: str(body.method_approval_reference),
      weighed_at: body.weighed_at ?? null,
      weighing_place: body.weighing_place ?? null,
      weighing_reference: body.weighing_reference ?? null,
      signatory_name: body.signatory.name.trim(),
      signatory_position: body.signatory.position ?? null,
      signed_at: body.signed_at ?? nowIso,
      submitted_at: body.submitted_at ?? null,
      superseded_at: null,
      doc_number: doc.doc_number,
      document_id: doc.document_id,
      generated_document_id: doc.generated_document_id,
      created_at: nowIso,
    };
    d.vgm.push(declaration);
    const cu = container.weight_unit ?? unit;
    container.weight_unit = cu;
    container.vgm_weight = inUnit(result.verified_gross_mass, unit, cu);
    container.vgm_method = body.method;
    if (!container.tare_weight && result.tare_mass) container.tare_weight = inUnit(result.tare_mass, unit, cu);
    if (body.method === "method_2" && result.cargo_mass) {
      const cargo = result.packing_mass ? plain(add(result.cargo_mass, result.packing_mass)) : result.cargo_mass;
      container.cargo_weight = inUnit(cargo, unit, cu);
    }
    container.vgm_submitted_at = body.submitted_at ?? null;
    const version = applied(s.id, "shipment.vgm_declared", {
      container_id: container.id,
      container_number: container.container_number,
      method: body.method,
      verified_gross_mass: result.verified_gross_mass,
      mass_unit: unit,
      document_id: doc.document_id,
      doc_number: doc.doc_number,
      ...(vgmSubmitted(d) ? { vgm_submitted: true } : {}),
    }, declaration.id);
    return versioned(
      {
        declaration,
        expected_gross_mass: f4(result.expected_gross_mass),
        difference: f4(result.difference),
        document_id: doc.document_id,
        generated_document_id: doc.generated_document_id,
        approval_id: doc.approval_id,
      },
      version,
    );
  },
};

let registered = false;

export function registerVgmMocks(): void {
  if (registered) return;
  registered = true;
  defineMockOp("declare_vgm", async ({ path, body, ifMatch }) => (await mockVgmApi.declare(path!.shipment_id, path!.container_id, body!, { ifMatch })).data);
}
