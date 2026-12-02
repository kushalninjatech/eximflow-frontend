/**
 * Mock "Read with AI" / "Draft with AI" results for the shipment-ops forms (AI twins, plan §6.3), served through
 * `POST /ai/drafts` (`lib/api/ai-drafts`). Each draft is built from the shipment's synthetic data so the values
 * fit the record; nothing is saved: the person reviews field by field and the form saves as usual.
 *
 * - booking_confirmation (document_reading): the carrier's booking confirmation → number, vessel, voyage, ETD/ETA, cut-offs
 * - container_release (document_reading): the release order / CY receipt → number, size/type, seals, tare
 * - weighbridge_ticket (document_reading): the ticket → weighed VGM, time, place, ticket number
 * - packing_list (document_drafting): ranges from the product packings of each cargo line
 * - bl_draft (document_reading): the carrier's BL / AWB draft → type, number, BL form, freight terms, originals, copies
 */
import { registerDraftFixture, type DraftField } from "@/lib/api/ai-drafts";
import type { Evidence } from "@/lib/api/core/types";
import { currentBooking, withImoCheckDigit } from "@/lib/api/bookings/logic";
import { withCheckDigit } from "@/lib/api/containers/iso6346";
import { suggestionsFor } from "@/lib/api/packing-lists/mock";
import { findShipmentContext } from "./context";
import { containersRead, opsOf } from "./state";

const DAY = 86_400_000;
const ev = (source_label: string, quote: string, document_id: string, page = 1, bbox?: [number, number, number, number]): Evidence => ({ document_id, page, bbox, quote, source_label });

function shipmentOf(subject: { type: string; id: string } | undefined) {
  return subject ? findShipmentContext(subject.id) : null;
}

const iso = (ms: number) => new Date(ms).toISOString();

registerDraftFixture("booking_confirmation", ({ subject }) => {
  const s = shipmentOf(subject);
  if (!s) return { fields: [], missing: [] };
  const b = currentBooking(opsOf(s.id).bookings);
  const doc = `doc_bc_${s.ref.toLowerCase()}`;
  const label = `${s.carrier?.name ?? "Carrier"} booking confirmation`;
  const base = b?.etd ? new Date(b.etd).getTime() : Date.now() + 9 * DAY;
  const number = b?.booking_number ?? `${(s.carrier?.name ?? "CARR").replace(/[^A-Z]/gi, "").slice(0, 4).toUpperCase()}${String(s.ref.replace(/\D/g, "")).padStart(4, "0")}7731`;
  const air = s.mode === "air";
  const fields: DraftField[] = [
    { path: "booking_number", label: "Booking number", value: number, confidence: 0.99, evidence: [ev(label, `Booking No.: ${number}`, doc, 1, [0.12, 0.14, 0.42, 0.17])] },
    ...(air
      ? [{ path: "voyage_no", label: "Flight", value: b?.voyage_no ?? "EK 501", confidence: 0.97, evidence: [ev(label, `Flight ${b?.voyage_no ?? "EK 501"}`, doc, 1, [0.12, 0.22, 0.4, 0.25])] }]
      : [
          { path: "vessel_name", label: "Vessel", value: b?.vessel_name ?? "Northern Star", confidence: 0.98, evidence: [ev(label, `Vessel: ${b?.vessel_name ?? "Northern Star"}`, doc, 1, [0.12, 0.22, 0.46, 0.25])] },
          { path: "voyage_no", label: "Voyage", value: b?.voyage_no ?? "0471W", confidence: 0.97, evidence: [ev(label, `Voyage ${b?.voyage_no ?? "0471W"}`, doc, 1, [0.5, 0.22, 0.66, 0.25])] },
          { path: "vessel_imo", label: "IMO number", value: b?.vessel_imo ?? withImoCheckDigit("936241"), confidence: 0.86, evidence: [ev(label, `IMO ${b?.vessel_imo ?? withImoCheckDigit("936241")}`, doc, 1, [0.12, 0.26, 0.34, 0.29])], reasoning: "Printed in small type under the vessel name. Check this." },
        ]),
    { path: "etd", label: "ETD", value: iso(base), display: new Date(base).toUTCString().slice(5, 22), confidence: 0.95, evidence: [ev(label, "ETD (local)", doc, 1, [0.12, 0.31, 0.4, 0.34])] },
    { path: "eta", label: "ETA", value: iso(base + (air ? 1 : 24) * DAY), display: new Date(base + (air ? 1 : 24) * DAY).toUTCString().slice(5, 22), confidence: 0.93, evidence: [ev(label, "ETA (local)", doc, 1, [0.5, 0.31, 0.8, 0.34])] },
    { path: "si_cutoff", label: "SI cut-off", value: iso(base - 3 * DAY), display: new Date(base - 3 * DAY).toUTCString().slice(5, 22), confidence: 0.94, evidence: [ev(label, "SI / documentation cut-off", doc, 1, [0.12, 0.42, 0.6, 0.45])] },
    { path: "vgm_cutoff", label: "VGM cut-off", value: iso(base - 2 * DAY), display: new Date(base - 2 * DAY).toUTCString().slice(5, 22), confidence: 0.92, evidence: [ev(label, "VGM cut-off", doc, 1, [0.12, 0.46, 0.6, 0.49])] },
    { path: "cy_cutoff", label: air ? "Cargo acceptance" : "CY cut-off", value: iso(base - 1.5 * DAY), display: new Date(base - 1.5 * DAY).toUTCString().slice(5, 22), confidence: 0.9, evidence: [ev(label, air ? "Cargo acceptance" : "CY / port cut-off", doc, 1, [0.12, 0.5, 0.6, 0.53])] },
  ];
  return { fields, missing: air ? [] : [{ path: "empty_pickup_depot", label: "Empty pick-up depot" }] };
});

registerDraftFixture("container_release", ({ subject, current }) => {
  const s = shipmentOf(subject);
  if (!s) return { fields: [], missing: [] };
  const n = containersRead(opsOf(s.id)).length + 1;
  const owner = (s.carrier?.name ?? "MSKU").replace(/[^A-Z]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  const number = withCheckDigit(`${owner}U${String(305430 + n * 7).padStart(6, "0")}`);
  const doc = `doc_ro_${s.ref.toLowerCase()}`;
  const label = "Release order";
  const fields: DraftField[] = [];
  if (!current?.container_number) fields.push({ path: "container_number", label: "Container number", value: number, confidence: 0.96, evidence: [ev(label, `Container ${number}`, doc, 1, [0.1, 0.3, 0.42, 0.33])] });
  if (!current?.size_type) fields.push({ path: "size_type", label: "Size/type", value: "22G1", display: "22G1 · 20 ft general purpose", confidence: 0.94, evidence: [ev(label, "20' DV", doc, 1, [0.46, 0.3, 0.6, 0.33])] });
  fields.push({ path: "seal_numbers", label: "Seals", value: `HL${4471200 + n}`, confidence: 0.88, evidence: [ev(label, `Seal HL${4471200 + n}`, doc, 1, [0.1, 0.36, 0.4, 0.39])], reasoning: "Handwritten on the CY receipt. Check this." });
  fields.push({ path: "tare_weight", label: "Tare (kg)", value: "2230", confidence: 0.91, evidence: [ev(label, "Tare 2,230 kg", doc, 1, [0.6, 0.36, 0.82, 0.39])] });
  return { fields, missing: [] };
});

registerDraftFixture("weighbridge_ticket", ({ subject, current }) => {
  const s = shipmentOf(subject);
  if (!s) return { fields: [], missing: [] };
  const c = containersRead(opsOf(s.id)).find((x) => x.id === current?.container_id);
  const gross = (c?.contents ?? []).reduce((sum, x) => sum + Number(x.gross_weight ?? 0), 0);
  const tare = Number(c?.tare_weight ?? 2230);
  const vgm = String(Math.round(gross + tare + 118));
  const doc = `doc_wb_${s.ref.toLowerCase()}`;
  const label = "Weighbridge ticket";
  return {
    fields: [
      { path: "verified_gross_mass", label: "Weighed VGM (kg)", value: vgm, confidence: 0.97, evidence: [ev(label, `Gross ${vgm} kg`, doc, 1, [0.5, 0.4, 0.8, 0.44])] },
      { path: "weighed_at", label: "Weighed at", value: iso(Date.now() - 5 * 3_600_000), confidence: 0.92, evidence: [ev(label, "Date / time in", doc, 1, [0.1, 0.3, 0.4, 0.33])] },
      { path: "weighing_place", label: "Weighbridge", value: `${s.pol.name} CFS weighbridge 2`, confidence: 0.9, evidence: [ev(label, "Weighbridge 2", doc, 1, [0.1, 0.18, 0.5, 0.21])] },
      { path: "weighing_reference", label: "Ticket number", value: `WB-${s.ref.replace(/\D/g, "")}-${String(c?.container_number ?? "0000").slice(-4)}`, confidence: 0.95, evidence: [ev(label, "Ticket No.", doc, 1, [0.6, 0.12, 0.9, 0.15])] },
    ],
    missing: [],
  };
});

registerDraftFixture("packing_list", ({ subject }) => {
  const s = shipmentOf(subject);
  if (!s) return { fields: [], missing: [] };
  const fields: DraftField[] = suggestionsFor(s).map((sg) => ({
    path: `suggestion.${sg.product_packing_id}`,
    label: `Line ${sg.line_no}`,
    value: "1",
    display: `${sg.packages} × ${sg.package_type} (${sg.packing_name})`,
    confidence: 0.93,
    evidence: [ev(`Product packing: ${sg.packing_name}`, `${sg.quantity} ${sg.quantity_unit} in ${sg.packages} ${sg.package_type}`, `doc_pp_${sg.product_packing_id}`)],
    reasoning: "From the product's packing master and the quantity on the cargo line.",
  }));
  return { fields, missing: [] };
});

registerDraftFixture("bl_draft", ({ subject }) => {
  const s = shipmentOf(subject);
  if (!s) return { fields: [], missing: [] };
  const b = currentBooking(opsOf(s.id).bookings);
  const air = s.mode === "air";
  const doc = `doc_bl_${s.ref.toLowerCase()}`;
  const label = `${s.carrier?.name ?? "Carrier"} ${air ? "air waybill" : "bill of lading"} draft`;
  // Carriers print the booking number as the BL number, with their SCAC prefix when it has none.
  const bookingNo = b?.booking_number?.replace(/\W/g, "") ?? null;
  const scac = (s.carrier?.name ?? "CARR").replace(/[^A-Z]/gi, "").slice(0, 4).toUpperCase();
  const number = air ? "17644712032" : bookingNo ? (/^[A-Z]{4}/.test(bookingNo) ? bookingNo : `${scac}${bookingNo}`) : null;
  const toOrder = !!s.lc && /to the order/i.test(s.lc.consignee_wording);
  const freight = s.freight_terms ?? (["CIF", "CFR", "CPT", "CIP", "DAP", "DPU", "DDP"].includes(s.incoterm) ? "prepaid" : "collect");
  const fields: DraftField[] = [
    { path: "document_type_code", label: "Document", value: air ? "AWB" : "BL", confidence: 0.99, evidence: [ev(label, air ? "AIR WAYBILL" : "BILL OF LADING", doc, 1, [0.3, 0.05, 0.7, 0.08])] },
    ...(number ? [{ path: "number", label: air ? "AWB number" : "BL number", value: number, confidence: 0.96, evidence: [ev(label, `${air ? "AWB" : "B/L"} No. ${number}`, doc, 1, [0.62, 0.1, 0.92, 0.13])] }] : []),
    ...(air
      ? []
      : [
          { path: "bl_form", label: "BL form", value: toOrder ? "order" : "straight", display: toOrder ? "To order" : "Straight", confidence: 0.92, evidence: [ev(label, toOrder ? `Consignee: ${s.lc?.consignee_wording}` : `Consignee: ${s.consignee?.name ?? ""}`, doc, 1, [0.08, 0.2, 0.5, 0.26])] },
          { path: "originals_count", label: "Originals", value: String(s.lc?.originals_required ?? 3), confidence: 0.9, evidence: [ev(label, `Number of original B(s)/L: ${s.lc?.originals_required ?? 3}`, doc, 1, [0.55, 0.72, 0.9, 0.75])] },
        ]),
    { path: "freight_terms", label: "Freight", value: freight, display: freight === "prepaid" ? "Prepaid" : "Collect", confidence: 0.94, evidence: [ev(label, `FREIGHT ${freight.toUpperCase()}`, doc, 1, [0.08, 0.66, 0.4, 0.69])] },
  ];
  return { fields, missing: air ? [] : [{ path: "copies_count", label: "Copies" }] };
});
