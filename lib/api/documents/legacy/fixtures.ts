// Synthetic demo data only (CLAUDE.md rule 5). Times are relative to now.
import { DAY, HOUR, MIN, fromNow } from "@/lib/api/core/mock";
import type { DocumentDetail, DocumentField, Finding, FindingCounts } from "./types";

type F = [key: string, label: string, value: string, confidence: number, compared: string[], status?: DocumentField["status"]];

function fields(rows: F[]): DocumentField[] {
  return rows.map(([key, label, value, confidence, compared_with, status = "match"]) => ({
    key,
    label,
    value,
    confidence,
    status,
    compared_with,
    evidence: { page: 1, quote: value },
  }));
}

export function countFindings(findings: Finding[]): FindingCounts {
  return {
    blocking: findings.filter((f) => f.severity === "blocking").length,
    warning: findings.filter((f) => f.severity === "warning").length,
    open: findings.filter((f) => f.decision === null).length,
    open_blocking: findings.filter((f) => f.severity === "blocking" && f.decision === null).length,
    to_correct: findings.filter((f) => f.decision === "correct").length,
    total: findings.length,
  };
}

type Draft = Omit<DocumentDetail, "fields_count" | "lowest_confidence" | "findings" | "finding_counts"> & { findings: Omit<Finding, "decision">[] };

function build(d: Draft): DocumentDetail {
  const findings: Finding[] = d.findings.map((f) => ({ ...f, decision: null }));
  return {
    ...d,
    findings,
    finding_counts: countFindings(findings),
    fields_count: d.fields.length,
    lowest_confidence: d.fields.length ? Math.min(...d.fields.map((f) => f.confidence)) : null,
  };
}

/** PL and CoA both feed the same shipping instructions. */
const EXP_0415_SI_CUTOFF = fromNow(2 * DAY + 4 * HOUR);

const BL_0409: Draft = {
  id: "doc-bl-0409",
  kind: "bl_draft",
  kind_label: "BL draft",
  title: "BL draft v2",
  shipment_ref: "EXP-0409",
  customer: "Busan Textile Co.",
  cargo: "Combed cotton yarn",
  source: { from: "Evergreen", via: "BlueWave", channel: "email" },
  received_at: fromNow(-48 * MIN),
  read_at: fromNow(-46 * MIN),
  reviewed_at: null,
  cutoff: { label: "SI cut-off", at: fromNow(20 * HOUR) },
  extraction: "extracted",
  review: "needs_review",
  page_count: 1,
  reference: "EGLV 0904 1187 2215",
  next_version_label: "v3",
  compared_with: [
    { label: "Commercial invoice", ok: true },
    { label: "Packing list", ok: true },
    { label: "Booking", ok: true },
    { label: "Buyer master", ok: true },
  ],
  correction_recipient: { name: "BlueWave Logistics", short_name: "BlueWave Logistics", role: "forwarder", recipient_class: "forwarder" },
  correction_approval_id: null,
  matched_summary: "containers, seals, packages, weights, ports, vessel…",
  fields: fields([
    ["shipper", "Shipper", "MERIDIAN EXPORTS PVT LTD", 0.99, ["Invoice", "Booking"]],
    ["booking_no", "Booking no.", "MAA2611047", 0.99, ["Booking"]],
    ["consignee", "Consignee", "BUSAN TEXTILE CO", 0.98, ["Invoice", "Buyer master"], "mismatch"],
    ["notify_party", "Notify party", "SAME AS CONSIGNEE", 0.95, ["Buyer instructions"], "check"],
    ["vessel_voyage", "Vessel / voyage", "EVER LUCID / 112E", 0.97, ["Booking"]],
    ["pol", "Port of loading", "CHENNAI (INMAA)", 0.99, ["Booking"]],
    ["pod", "Port of discharge", "BUSAN (KRPUS)", 0.99, ["Booking"]],
    ["container_1", "Container 1", "EGHU9055123", 0.96, ["Packing list", "Booking"]],
    ["seal_1", "Seal 1", "EMC77120", 0.93, ["Packing list"]],
    ["container_2", "Container 2", "EGHU9061708", 0.96, ["Packing list", "Booking"]],
    ["seal_2", "Seal 2", "EMC77134", 0.94, ["Packing list"]],
    ["packages", "Packages", "1,152 CTNS", 0.99, ["Invoice", "Packing list"]],
    ["gross_weight", "Gross weight", "34,906.000 KG", 0.98, ["Packing list"]],
    ["net_weight", "Net weight", "33,177.600 KG", 0.98, ["Packing list"]],
    ["description", "Description of goods", "100% COMBED COTTON YARN NE 30/1", 0.97, ["Invoice"]],
    ["hs_code", "HS code", "5205.24", 0.99, ["Invoice", "Shipping bill"], "mismatch"],
    ["freight_terms", "Freight", "FREIGHT PREPAID", 0.99, ["Booking"]],
  ]),
  findings: [
    {
      id: "fnd-0409-1",
      n: 1,
      field: "consignee",
      title: "Consignee name incomplete",
      severity: "blocking",
      current: "BUSAN TEXTILE CO",
      expected: "BUSAN TEXTILE CO., LTD.",
      expected_source: "Invoice · master",
      reasoning: "The legal suffix is missing. The preferential certificate of origin and the buyer’s import entry use “CO., LTD.”, so customs at destination can flag the mismatch.",
      correction: "Consignee: BUSAN TEXTILE CO., LTD.",
    },
    {
      id: "fnd-0409-2",
      n: 2,
      field: "hs_code",
      title: "HS code differs from invoice",
      severity: "blocking",
      current: "HS 5205.24",
      expected: "HS 5205.23",
      expected_source: "Invoice · shipping bill",
      reasoning: "Ne 30/1 is about 197 decitex, which falls in 5205.23. The BL repeats a code from an earlier shipment. Different codes across documents trigger customs queries.",
      correction: "HS code: 5205.23 (not 5205.24)",
    },
    {
      id: "fnd-0409-3",
      n: 3,
      field: "notify_party",
      title: "Notify party not as instructed",
      severity: "warning",
      current: "SAME AS CONSIGNEE",
      expected: "HANJIN CUSTOMS SERVICE, BUSAN",
      expected_source: "Buyer instructions",
      reasoning: "The buyer’s shipping instructions name their customs broker as the notify party. Not a bank issue, but it delays the arrival notice.",
      correction: "Notify party: HANJIN CUSTOMS SERVICE, BUSAN",
    },
  ],
  layout: [
    { heading: { title: "BILL OF LADING · DRAFT", reference: "B/L EGLV 0904 1187 2215" }, cells: [] },
    { cols: [1, 1], cells: [
      { label: "SHIPPER", lines: [[{ text: "MERIDIAN EXPORTS PVT LTD" }], [{ text: "GUINDY, CHENNAI 600032, INDIA" }]] },
      { label: "BOOKING NO.", lines: [[{ text: "MAA2611047" }]] },
    ] },
    { cols: [1, 1], cells: [
      { label: "CONSIGNEE", label_field: "consignee", lines: [[{ text: "BUSAN TEXTILE CO", field: "consignee" }], [{ text: "12 JUNGANG-DAERO, JUNG-GU, BUSAN" }]] },
      { label: "NOTIFY PARTY", label_field: "notify_party", lines: [[{ text: "SAME AS CONSIGNEE", field: "notify_party" }]] },
    ] },
    { cols: [2, 1, 1], cells: [
      { label: "VESSEL / VOYAGE", lines: [[{ text: "EVER LUCID / 112E" }]] },
      { label: "PORT OF LOADING", lines: [[{ text: "CHENNAI, INDIA" }]] },
      { label: "PORT OF DISCHARGE", lines: [[{ text: "BUSAN, KOREA" }]] },
    ] },
    { cols: [1.2, 0.8, 2, 1], cells: [
      { label: "CONTAINER / SEAL", lines: [[{ text: "EGHU 905512-3 / EMC77120" }], [{ text: "EGHU 906170-8 / EMC77134" }]] },
      { label: "PACKAGES", lines: [[{ text: "1,152 CARTONS" }]] },
      { label: "DESCRIPTION OF GOODS", lines: [[{ text: "2 X 40' HC S.T.C." }], [{ text: "100% COMBED COTTON YARN NE 30/1" }], [{ text: "FOR KNITTING · " }, { text: "HS 5205.24", field: "hs_code", marker: true }]] },
      { label: "GROSS WEIGHT", lines: [[{ text: "34,906.000 KGS" }], [{ text: "NET 33,177.600" }]] },
    ] },
    { cols: [1, 1], cells: [
      { label: "FREIGHT", lines: [[{ text: "FREIGHT PREPAID" }]] },
      { label: "PLACE / DATE OF ISSUE", lines: [[{ text: "CHENNAI / —" }]] },
    ] },
  ],
};

const BK_0418: Draft = {
  id: "doc-bk-0418",
  kind: "booking_confirmation",
  kind_label: "Booking confirmation",
  title: "Booking confirmation",
  shipment_ref: "EXP-0418",
  customer: "Rhein Chemie Handel GmbH",
  cargo: "Ethyl acetate, 80 drums",
  source: { from: "Hapag-Lloyd", via: "BlueWave", channel: "email" },
  received_at: fromNow(-5 * HOUR - 20 * MIN),
  read_at: fromNow(-5 * HOUR - 17 * MIN),
  reviewed_at: null,
  cutoff: { label: "DG declaration", at: fromNow(14 * HOUR + 10 * MIN) },
  extraction: "extracted",
  review: "needs_review",
  page_count: 1,
  reference: "HLCU 26NSA0418",
  next_version_label: "a revised confirmation",
  compared_with: [
    { label: "Booking request", ok: true },
    { label: "DG declaration", ok: true },
    { label: "SDS", ok: true },
    { label: "Packing list", ok: true },
  ],
  correction_recipient: { name: "BlueWave Logistics", short_name: "BlueWave Logistics", role: "forwarder", recipient_class: "forwarder" },
  correction_approval_id: null,
  matched_summary: "vessel, ports, equipment, weights, cut-offs…",
  fields: fields([
    ["shipper", "Shipper", "MERIDIAN EXPORTS PVT LTD", 0.99, ["Booking request"]],
    ["booking_no", "Booking no.", "26NSA0418", 0.99, ["Booking request"]],
    ["vessel_voyage", "Vessel / voyage", "HAMBURG EXPRESS / 047W", 0.97, ["Booking request"]],
    ["pol", "Port of loading", "NHAVA SHEVA (INNSA)", 0.99, ["Booking request"]],
    ["pod", "Port of discharge", "HAMBURG (DEHAM)", 0.99, ["Booking request"]],
    ["equipment", "Equipment", "3 X 20' DV", 0.98, ["Booking request"]],
    ["commodity", "Commodity", "ETHYL ACETATE", 0.97, ["DG declaration", "SDS"], "check"],
    ["packages", "Packages", "80 X 200 L STEEL DRUMS", 0.96, ["Packing list"]],
    ["gross_weight", "Gross weight", "15,240.000 KG", 0.95, ["Packing list", "VGM"]],
    ["si_cutoff", "SI cut-off", "03 DEC 10:00", 0.98, ["Booking request"]],
    ["vgm_cutoff", "VGM cut-off", "03 DEC 18:00", 0.98, ["Booking request"]],
    ["dg_cutoff", "DG cut-off", "02 DEC 12:00", 0.97, ["Booking request"]],
  ]),
  findings: [
    {
      id: "fnd-0418-1",
      n: 1,
      field: "commodity",
      title: "DG details missing from commodity",
      severity: "warning",
      current: "ETHYL ACETATE",
      expected: "ETHYL ACETATE, UN 1173, CLASS 3, PG II",
      expected_source: "DG declaration · SDS",
      reasoning: "The confirmation drops the UN number, class and packing group. The booking stands, but the SI and BL must repeat the DG declaration exactly, so it is cheaper to fix it here.",
      correction: "Commodity: ETHYL ACETATE, UN 1173, CLASS 3, PG II",
    },
  ],
  layout: [
    { heading: { title: "BOOKING CONFIRMATION", reference: "HLCU 26NSA0418" }, cells: [] },
    { cols: [1, 1], cells: [
      { label: "SHIPPER", lines: [[{ text: "MERIDIAN EXPORTS PVT LTD" }], [{ text: "NAVI MUMBAI 400703, INDIA" }]] },
      { label: "BOOKING NO.", lines: [[{ text: "26NSA0418" }]] },
    ] },
    { cols: [2, 1, 1], cells: [
      { label: "VESSEL / VOYAGE", lines: [[{ text: "HAMBURG EXPRESS / 047W" }]] },
      { label: "PORT OF LOADING", lines: [[{ text: "NHAVA SHEVA" }]] },
      { label: "PORT OF DISCHARGE", lines: [[{ text: "HAMBURG" }]] },
    ] },
    { cols: [0.8, 2, 1], cells: [
      { label: "EQUIPMENT", lines: [[{ text: "3 X 20' DV" }]] },
      { label: "COMMODITY", label_field: "commodity", lines: [[{ text: "ETHYL ACETATE", field: "commodity" }], [{ text: "80 X 200 L STEEL DRUMS" }]] },
      { label: "GROSS WEIGHT", lines: [[{ text: "15,240.000 KGS" }]] },
    ] },
    { cols: [1, 1, 1], cells: [
      { label: "SI CUT-OFF", lines: [[{ text: "03 DEC 10:00" }]] },
      { label: "VGM CUT-OFF", lines: [[{ text: "03 DEC 18:00" }]] },
      { label: "DG CUT-OFF", lines: [[{ text: "02 DEC 12:00" }]] },
    ] },
  ],
};

const PL_0415: Draft = {
  id: "doc-pl-0415",
  kind: "packing_list",
  kind_label: "Packing list",
  title: "Packing list",
  shipment_ref: "EXP-0415",
  customer: "Hanseatic Pharma Trading",
  cargo: "Paracetamol API, 12 MT",
  source: { from: "Suvidha Pharmachem", channel: "email" },
  received_at: fromNow(-1 * DAY - 3 * HOUR),
  read_at: fromNow(-1 * DAY - 2 * HOUR - 55 * MIN),
  reviewed_at: fromNow(-23 * HOUR),
  cutoff: { label: "SI cut-off", at: EXP_0415_SI_CUTOFF },
  extraction: "extracted",
  review: "checked",
  page_count: 1,
  reference: "PL-SP-2611",
  next_version_label: "a revised packing list",
  compared_with: [
    { label: "Commercial invoice", ok: true },
    { label: "Purchase order", ok: true },
    { label: "Booking", ok: true },
  ],
  correction_recipient: { name: "Suvidha Pharmachem · QA", short_name: "Suvidha Pharmachem", role: "supplier", recipient_class: "supplier" },
  correction_approval_id: null,
  matched_summary: "consignee, packages, weights, batch, marks…",
  fields: fields([
    ["exporter", "Exporter", "MERIDIAN EXPORTS PVT LTD", 0.99, ["Invoice"]],
    ["consignee", "Consignee", "HANSEATIC PHARMA TRADING", 0.98, ["Invoice", "Buyer master"]],
    ["description", "Description of goods", "PARACETAMOL API (BP/USP)", 0.98, ["Invoice"]],
    ["batch", "Batch", "PCM-2611", 0.97, ["Purchase order"]],
    ["packages", "Packages", "480 FIBRE DRUMS", 0.99, ["Invoice"]],
    ["net_weight", "Net weight", "12,000.000 KG", 0.99, ["Invoice"]],
    ["gross_weight", "Gross weight", "13,104.000 KG", 0.98, ["Booking"]],
    ["marks", "Marks", "HPT/RTM/1-480", 0.96, ["Invoice"]],
    ["pol", "Port of loading", "NHAVA SHEVA (INNSA)", 0.99, ["Booking"]],
    ["pod", "Port of discharge", "ROTTERDAM (NLRTM)", 0.99, ["Booking"]],
    ["invoice_no", "Invoice no.", "CI-0415", 0.99, ["Invoice"]],
  ]),
  findings: [],
  layout: [
    { heading: { title: "PACKING LIST", reference: "PL-SP-2611" }, cells: [] },
    { cols: [1, 1], cells: [
      { label: "EXPORTER", lines: [[{ text: "MERIDIAN EXPORTS PVT LTD" }], [{ text: "NAVI MUMBAI 400703, INDIA" }]] },
      { label: "CONSIGNEE", lines: [[{ text: "HANSEATIC PHARMA TRADING" }], [{ text: "ROTTERDAM, NETHERLANDS" }]] },
    ] },
    { cols: [1.6, 1, 1, 1], cells: [
      { label: "DESCRIPTION", lines: [[{ text: "PARACETAMOL API (BP/USP)" }], [{ text: "BATCH PCM-2611" }]] },
      { label: "PACKAGES", lines: [[{ text: "480 FIBRE DRUMS" }]] },
      { label: "NET WEIGHT", lines: [[{ text: "12,000.000 KGS" }]] },
      { label: "GROSS WEIGHT", lines: [[{ text: "13,104.000 KGS" }]] },
    ] },
    { cols: [1, 1, 1], cells: [
      { label: "MARKS", lines: [[{ text: "HPT/RTM/1-480" }]] },
      { label: "PORTS", lines: [[{ text: "NHAVA SHEVA → ROTTERDAM" }]] },
      { label: "INVOICE NO.", lines: [[{ text: "CI-0415" }]] },
    ] },
  ],
};

const COO_0402: Draft = {
  id: "doc-coo-0402",
  kind: "certificate_of_origin",
  kind_label: "Certificate of origin",
  title: "Certificate of origin",
  shipment_ref: "EXP-0402",
  customer: "Al Safa Foodstuff",
  cargo: "Whole cumin, 18 MT",
  source: { from: "Chamber of commerce", via: "BlueWave", channel: "upload" },
  received_at: fromNow(-3 * DAY - 2 * HOUR),
  read_at: fromNow(-3 * DAY - 1 * HOUR - 58 * MIN),
  reviewed_at: fromNow(-2 * DAY - 20 * HOUR),
  cutoff: { label: "Gate-in", at: fromNow(1 * DAY + 6 * HOUR) },
  extraction: "extracted",
  review: "checked",
  page_count: 1,
  reference: "COO/2611/88412",
  next_version_label: "a reissued certificate",
  compared_with: [
    { label: "Commercial invoice", ok: true },
    { label: "Packing list", ok: true },
  ],
  correction_recipient: { name: "BlueWave Logistics", short_name: "BlueWave Logistics", role: "forwarder", recipient_class: "forwarder" },
  correction_approval_id: null,
  matched_summary: "exporter, consignee, goods, weights, invoice…",
  fields: fields([
    ["exporter", "Exporter", "MERIDIAN EXPORTS PVT LTD", 0.99, ["Invoice"]],
    ["consignee", "Consignee", "AL SAFA FOODSTUFF LLC", 0.98, ["Invoice"]],
    ["description", "Description of goods", "WHOLE CUMIN SEEDS", 0.98, ["Invoice"]],
    ["packages", "Packages", "720 PP BAGS", 0.97, ["Packing list"]],
    ["gross_weight", "Gross weight", "18,360.000 KG", 0.97, ["Packing list"]],
    ["invoice_no", "Invoice no.", "CI-0402", 0.99, ["Invoice"]],
    ["origin", "Country of origin", "INDIA", 0.99, ["Invoice"]],
    ["transport", "Means of transport", "SEA · INMUN → AEJEA", 0.96, ["Booking"]],
    ["hs_code", "HS code", "0909.31", 0.98, ["Invoice"]],
  ]),
  findings: [],
  layout: [
    { heading: { title: "CERTIFICATE OF ORIGIN", reference: "COO/2611/88412" }, cells: [] },
    { cols: [1, 1], cells: [
      { label: "EXPORTER", lines: [[{ text: "MERIDIAN EXPORTS PVT LTD" }], [{ text: "MUNDRA, GUJARAT, INDIA" }]] },
      { label: "CONSIGNEE", lines: [[{ text: "AL SAFA FOODSTUFF LLC" }], [{ text: "JEBEL ALI, UAE" }]] },
    ] },
    { cols: [2, 1, 1], cells: [
      { label: "DESCRIPTION OF GOODS", lines: [[{ text: "WHOLE CUMIN SEEDS · HS 0909.31" }]] },
      { label: "PACKAGES", lines: [[{ text: "720 PP BAGS" }]] },
      { label: "GROSS WEIGHT", lines: [[{ text: "18,360.000 KGS" }]] },
    ] },
    { cols: [1, 1, 1], cells: [
      { label: "COUNTRY OF ORIGIN", lines: [[{ text: "INDIA" }]] },
      { label: "TRANSPORT", lines: [[{ text: "SEA · MUNDRA → JEBEL ALI" }]] },
      { label: "INVOICE NO.", lines: [[{ text: "CI-0402" }]] },
    ] },
  ],
};

const COA_0415: Draft = {
  id: "doc-coa-0415",
  kind: "certificate_of_analysis",
  kind_label: "Certificate of analysis",
  title: "Certificate of analysis",
  shipment_ref: "EXP-0415",
  customer: "Hanseatic Pharma Trading",
  cargo: "Paracetamol API, 12 MT",
  source: { from: "Suvidha Pharmachem", channel: "email" },
  received_at: fromNow(-6 * MIN),
  read_at: null,
  reviewed_at: null,
  cutoff: { label: "SI cut-off", at: EXP_0415_SI_CUTOFF },
  extraction: "reading",
  review: "reading",
  page_count: 2,
  reference: "COA-PCM-2611",
  next_version_label: "a revised certificate",
  compared_with: [
    { label: "Purchase order", ok: true },
    { label: "Buyer specification", ok: true },
  ],
  correction_recipient: { name: "Suvidha Pharmachem · QA", short_name: "Suvidha Pharmachem", role: "supplier", recipient_class: "supplier" },
  correction_approval_id: null,
  matched_summary: "",
  fields: [],
  findings: [],
};

export function documentsFixture(): DocumentDetail[] {
  return [BL_0409, BK_0418, COA_0415, PL_0415, COO_0402].map(build);
}
