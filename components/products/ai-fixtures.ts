/**
 * Mock "Draft with AI" fixtures for the products and purchasing screens (POST /ai/drafts is F7's endpoint and a
 * MOCK until it ships). Synthetic, evidence-linked. Registered once at import.
 */
import { registerDraftFixture } from "@/lib/api/ai-drafts";

const ev = (source_label: string, quote: string, document_id: string, page = 1, bbox?: [number, number, number, number]) => ({ document_id, page, bbox, quote, source_label });

let done = false;
export function registerProductDraftFixtures(): void {
  if (done) return;
  done = true;

  // PRD-03a: customs description from the product's facts and earlier declarations.
  registerDraftFixture("product_customs_description", (req) => {
    const c = req.current ?? {};
    const name = String(c.name ?? "Goods");
    const tech = c.technical_name ? `, ${String(c.technical_name)}` : "";
    const grade = c.grade ? `, grade ${String(c.grade)}` : "";
    const hs = c.hs_code ? ` (HS ${String(c.hs_code).slice(0, 6)})` : "";
    return {
      fields: [
        {
          path: "customs_description",
          label: "Customs description",
          value: `${name}${tech}${grade}${hs}`.slice(0, 500),
          confidence: 0.92,
          evidence: [ev("Last export declaration", `${name}${tech}`, "doc_decl_last", 1, [0.1, 0.42, 0.72, 0.46])],
          reasoning: "Built from the product's name, technical name and grade, matching the wording used on the last declaration.",
        },
      ],
      missing: [],
    };
  });

  // PRD-03d: dangerous-goods details read from the safety data sheet (section 14).
  registerDraftFixture("product_dg_from_sds", () => ({
    fields: [
      { path: "un_number", label: "UN number", value: "1219", confidence: 0.98, evidence: [ev("Safety data sheet · section 14.1", "UN 1219", "doc_sds", 6, [0.12, 0.3, 0.34, 0.33])] },
      { path: "proper_shipping_name", label: "Proper shipping name", value: "ISOPROPANOL", confidence: 0.96, evidence: [ev("Safety data sheet · section 14.2", "ISOPROPANOL (ISOPROPYL ALCOHOL)", "doc_sds", 6, [0.12, 0.34, 0.7, 0.37])] },
      { path: "imdg_class", label: "IMDG class", value: "3", confidence: 0.97, evidence: [ev("Safety data sheet · section 14.3", "Class 3", "doc_sds", 6, [0.12, 0.38, 0.3, 0.41])] },
      { path: "packing_group", label: "Packing group", value: "II", confidence: 0.95, evidence: [ev("Safety data sheet · section 14.4", "Packing group II", "doc_sds", 6, [0.12, 0.42, 0.4, 0.45])] },
      { path: "flash_point_c", label: "Flash point (°C)", value: "12", confidence: 0.88, evidence: [ev("Safety data sheet · section 9", "Flash point: 12 °C (closed cup)", "doc_sds", 4, [0.12, 0.55, 0.6, 0.58])] },
      { path: "ems", label: "EmS", value: "F-E, S-D", confidence: 0.84, evidence: [ev("Safety data sheet · section 14.6", "EmS F-E, S-D", "doc_sds", 6, [0.12, 0.5, 0.4, 0.53])], reasoning: "Read from a table cell; check this." },
    ],
    missing: [],
  }));

  // PO-02: draft a purchase order from a sales order and the product's preferred supplier.
  registerDraftFixture("purchase_order_from_sales_order", (req) => {
    const c = req.current ?? {};
    const fields = [
      { path: "cargo_ready_date", label: "Cargo ready", value: new Date(Date.now() + 18 * 86_400_000).toISOString().slice(0, 10), confidence: 0.86, evidence: [ev("Sales order", "Ship by in 4 weeks; supplier lead time 14 days", "doc_so")], reasoning: "Ship-by date less the time to stuff and move the container." },
      { path: "payment_terms", label: "Payment terms", value: "30% advance, 70% against dispatch", confidence: 0.9, evidence: [ev("Last purchase order with this supplier", "30% advance, 70% against dispatch", "doc_po_last")] },
      { path: "notes", label: "Notes", value: "Mark cartons with the buyer's PO number and lot.", confidence: 0.8, evidence: [ev("Sales order · packing notes", "Buyer PO number on every carton", "doc_so")] },
    ];
    return { fields: fields.filter((f) => !c[f.path]), missing: [{ path: "incoterm_place", label: "Incoterm place" }] };
  });

  // PO-04: the supplier's confirmation (email or proforma) read for dates.
  registerDraftFixture("purchase_order_acknowledgement", () => ({
    fields: [
      { path: "acknowledged_on", label: "Supplier confirmed on", value: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), confidence: 0.95, evidence: [ev("Supplier email", "We confirm your order — see attached PI", "msg_supplier_ack")] },
      { path: "cargo_ready_date", label: "Cargo ready", value: new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10), confidence: 0.87, evidence: [ev("Supplier proforma", "Ready for dispatch in 3 weeks", "doc_supplier_pi", 1, [0.1, 0.62, 0.6, 0.65])], reasoning: "“3 weeks” from the proforma date." },
    ],
    missing: [],
  }));
}
registerProductDraftFixtures();
