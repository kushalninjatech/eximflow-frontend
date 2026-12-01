/**
 * Synthetic warehouses, receipts, lots, allocations and inspections. Lots of IPA (one close to expiry), pepper,
 * cardamom (part reserved to SO-26-0055), poplin (received against PO-26-0033), rice (expired), acetic acid on
 * hold and dyes waiting for QC. Dates relative to today.
 */
import { DAY, dayFromNow, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/products/mock-kit";
import { pid } from "@/lib/api/products/fixtures";
import { SUPPLIERS } from "@/lib/api/products/parties";
import { poId, SALES_ORDERS, SHIPMENTS } from "@/lib/api/purchasing/fixtures";
import type { GoodsReceipt, Inspection, LotAllocation, LotDetail, Warehouse } from "./types";

export const ST = { warehouse: 0x61, receipt: 0x62, receiptLine: 0x63, lot: 0x64, movement: 0x65, allocation: 0x66, inspection: 0x67 } as const;
export const lotId = (n: number) => fixtureId(ST.lot, n);
export const whId = (n: number) => fixtureId(ST.warehouse, n);
export const grnId = (n: number) => fixtureId(ST.receipt, n);

export function warehouseFixtures(): Warehouse[] {
  return [
    { id: whId(1), code: "BHW", name: "Bhiwandi warehouse", kind: "warehouse", country: "IN", city: "Bhiwandi" },
    { id: whId(2), code: "KOC", name: "Kochi spice store", kind: "warehouse", country: "IN", city: "Kochi" },
    { id: whId(3), code: "JAFZ", name: "Jebel Ali FZ (3PL)", kind: "warehouse", country: "AE", city: "Dubai" },
    { id: whId(4), code: "MRB-F", name: "Morbi factory (stuffing)", kind: "factory", country: "IN", city: "Morbi" },
  ];
}

// PO line ids follow purchasing/fixtures.ts line order: 1 IPA, 2 pepper, 3 poplin navy, 4 poplin white, 5 tiles,
// 6 pumps, 7 dyes, 8 cardamom, 9 flanges, 10 towels, 11 acetic, 12 flanges (archived).
const poLine = (n: number) => fixtureId(0x42, n);

export function receiptFixtures(): GoodsReceipt[] {
  const [, kerala, coimbatore] = SUPPLIERS;
  return [
    {
      id: grnId(1),
      ref: "GRN-26-0011",
      purchase_order_id: poId(7),
      purchase_order_ref: "PO-26-0037",
      supplier_id: kerala.id,
      supplier_name: kerala.name,
      warehouse_id: whId(2),
      warehouse_name: "Kochi spice store",
      received_on: dayFromNow(-62),
      status: "posted",
      reversal_reason: null,
      notes: "20 kg rejected: moisture above 12% in four cartons.",
      lines: [
        { id: fixtureId(ST.receiptLine, 1), purchase_order_line_id: poLine(8), product_id: pid(5), sku: "SPC-CRD-8MM", product_name: "Green cardamom 8 mm bold", unit: "KGM", received_qty: "2000", accepted_qty: "1980", rejected_qty: "20", rejection_reason: "Moisture above 12%", lot_id: lotId(3), lot_no: "CRD-2611-A", batch_no: "KSG/26/114", mfg_date: dayFromNow(-75), expiry_date: dayFromNow(290) },
      ],
      version: 1,
      created_at: fromNow(-62 * DAY),
      updated_at: fromNow(-62 * DAY),
    },
    {
      id: grnId(2),
      ref: "GRN-26-0014",
      purchase_order_id: poId(3),
      purchase_order_ref: "PO-26-0033",
      supplier_id: coimbatore.id,
      supplier_name: coimbatore.name,
      warehouse_id: whId(1),
      warehouse_name: "Bhiwandi warehouse",
      received_on: dayFromNow(-1),
      status: "posted",
      reversal_reason: null,
      notes: "Part delivery: white only.",
      lines: [
        { id: fixtureId(ST.receiptLine, 2), purchase_order_line_id: poLine(4), product_id: pid(7), sku: "TEX-CPW-58", product_name: "Cotton poplin, dyed, 58\"", unit: "MTR", received_qty: "5000", accepted_qty: "4900", rejected_qty: "100", rejection_reason: "Shade variation on two rolls", lot_id: lotId(6), lot_no: "CPW-W-2612", batch_no: "CWM-D-8812", mfg_date: dayFromNow(-9), expiry_date: null },
      ],
      version: 1,
      created_at: fromNow(-1 * DAY),
      updated_at: fromNow(-1 * DAY),
    },
  ];
}

function lot(n: number, l: Omit<LotDetail, "id" | "quantity_free" | "results" | "version" | "created_at" | "updated_at" | "movements" | "allocations" | "coa_document_id"> & Partial<LotDetail>, ageDays: number): LotDetail {
  return {
    id: lotId(n),
    quantity_free: "0",
    results: [],
    coa_document_id: null,
    version: 1,
    created_at: fromNow(-ageDays * DAY),
    updated_at: fromNow(-Math.max(1, ageDays / 3) * DAY),
    movements: [{ id: fixtureId(ST.movement, n * 10), at: fromNow(-ageDays * DAY), kind: "receipt", quantity: l.quantity_received, ref: l.goods_receipt_ref ?? "Opening stock", note: null }],
    allocations: [],
    ...l,
  };
}

function alloc(n: number, lotN: number, subject: "sales_order" | "shipment", idx: number, quantity: string, unit: string, ageDays: number): LotAllocation {
  const s = subject === "sales_order" ? SALES_ORDERS[idx] : SHIPMENTS[idx];
  return { id: fixtureId(ST.allocation, n), lot_id: lotId(lotN), subject_type: subject, subject_id: s.id, subject_ref: s.ref, quantity, unit, created_at: fromNow(-ageDays * DAY) };
}

export function lotFixtures(): LotDetail[] {
  const wh = warehouseFixtures();
  const name = (i: number) => wh[i - 1].name;
  const lots: LotDetail[] = [
    lot(1, { lot_no: "IPA-2609-01", batch_no: "NS/IPA/0919", product_id: pid(1), sku: "CHM-IPA-99", product_name: "Isopropyl alcohol 99.9%", warehouse_id: whId(1), warehouse_name: name(1), unit: "KGM", quantity_received: "3200", quantity_on_hand: "3200", quantity_reserved: "0", mfg_date: dayFromNow(-340), expiry_date: dayFromNow(25), qc_status: "passed", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: "Narmada Solvents Pvt Ltd" }, 120),
    lot(2, { lot_no: "BP550-2610", batch_no: "KSG/26/098", product_id: pid(4), sku: "SPC-BP-550", product_name: "Black pepper 550 GL", warehouse_id: whId(2), warehouse_name: name(2), unit: "KGM", quantity_received: "6000", quantity_on_hand: "6000", quantity_reserved: "0", mfg_date: dayFromNow(-50), expiry_date: dayFromNow(680), qc_status: "passed", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: "Kerala Spice Growers Co-op" }, 48),
    lot(3, { lot_no: "CRD-2611-A", batch_no: "KSG/26/114", product_id: pid(5), sku: "SPC-CRD-8MM", product_name: "Green cardamom 8 mm bold", warehouse_id: whId(2), warehouse_name: name(2), unit: "KGM", quantity_received: "1980", quantity_on_hand: "1980", quantity_reserved: "1200", mfg_date: dayFromNow(-75), expiry_date: dayFromNow(290), qc_status: "passed", goods_receipt_id: grnId(1), goods_receipt_ref: "GRN-26-0011", supplier_name: "Kerala Spice Growers Co-op" }, 62),
    lot(4, { lot_no: "RCE-2512-07", batch_no: "PB-1121-77", product_id: pid(6), sku: "RCE-1121-SLA", product_name: "1121 Basmati rice, steam sella", warehouse_id: whId(3), warehouse_name: name(3), unit: "KGM", quantity_received: "25000", quantity_on_hand: "2500", quantity_reserved: "0", mfg_date: dayFromNow(-400), expiry_date: dayFromNow(-5), qc_status: "passed", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: null }, 360),
    lot(5, { lot_no: "AA-2611-IBC", batch_no: "NS/AA/1102", product_id: pid(2), sku: "CHM-AA-GL", product_name: "Glacial acetic acid", warehouse_id: whId(1), warehouse_name: name(1), unit: "KGM", quantity_received: "4000", quantity_on_hand: "4000", quantity_reserved: "0", mfg_date: dayFromNow(-30), expiry_date: dayFromNow(700), qc_status: "on_hold", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: "Narmada Solvents Pvt Ltd" }, 28),
    lot(6, { lot_no: "CPW-W-2612", batch_no: "CWM-D-8812", product_id: pid(7), sku: "TEX-CPW-58", product_name: "Cotton poplin, dyed, 58\"", warehouse_id: whId(1), warehouse_name: name(1), unit: "MTR", quantity_received: "4900", quantity_on_hand: "4900", quantity_reserved: "0", mfg_date: dayFromNow(-9), expiry_date: null, qc_status: "pending", goods_receipt_id: grnId(2), goods_receipt_ref: "GRN-26-0014", supplier_name: "Coimbatore Weaving Mills" }, 1),
    lot(7, { lot_no: "IPA-2611-02", batch_no: "NS/IPA/1107", product_id: pid(1), sku: "CHM-IPA-99", product_name: "Isopropyl alcohol 99.9%", warehouse_id: whId(1), warehouse_name: name(1), unit: "KGM", quantity_received: "6400", quantity_on_hand: "6400", quantity_reserved: "3200", mfg_date: dayFromNow(-20), expiry_date: dayFromNow(345), qc_status: "passed", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: "Narmada Solvents Pvt Ltd" }, 18),
    lot(8, { lot_no: "TWL-2610-B", batch_no: null, product_id: pid(8), sku: "TEX-TWL-500", product_name: "Terry kitchen towel 50×70", warehouse_id: whId(1), warehouse_name: name(1), unit: "C62", quantity_received: "1200", quantity_on_hand: "0", quantity_reserved: "0", mfg_date: null, expiry_date: null, qc_status: "passed", goods_receipt_id: null, goods_receipt_ref: null, supplier_name: "Coimbatore Weaving Mills" }, 70),
  ];
  // Reservations and their movements.
  lots[2].allocations = [alloc(1, 3, "sales_order", 1, "1200", "KGM", 50)];
  lots[2].movements.push({ id: fixtureId(ST.movement, 31), at: fromNow(-50 * DAY), kind: "allocation", quantity: "1200", ref: "SO-26-0055", note: null });
  lots[6].allocations = [alloc(2, 7, "shipment", 0, "3200", "KGM", 4)];
  lots[6].movements.push({ id: fixtureId(ST.movement, 71), at: fromNow(-4 * DAY), kind: "allocation", quantity: "3200", ref: "EXP-0421", note: null });
  lots[3].movements.push({ id: fixtureId(ST.movement, 41), at: fromNow(-200 * DAY), kind: "dispatch", quantity: "-22500", ref: "EXP-0388", note: null });
  lots[7].movements.push({ id: fixtureId(ST.movement, 81), at: fromNow(-40 * DAY), kind: "dispatch", quantity: "-1200", ref: "EXP-0402", note: null });
  // CoA results on the IPA lot (specs in products fixtures: appearance, purity, water, colour, density).
  lots[0].results = [
    { spec_id: fixtureId(0x13, 1), value: null, text_value: "Clear, colourless liquid" },
    { spec_id: fixtureId(0x13, 2), value: "99.94", text_value: null },
    { spec_id: fixtureId(0x13, 3), value: "0.04", text_value: null },
    { spec_id: fixtureId(0x13, 4), value: "5", text_value: null },
    { spec_id: fixtureId(0x13, 5), value: "0.7858", text_value: null },
  ];
  return lots;
}

export function inspectionFixtures(): Inspection[] {
  return [
    { id: fixtureId(ST.inspection, 1), ref: "INS-26-0007", agency: "Coastal Inspection Services", inspected_on: dayFromNow(-60), lot_ids: [lotId(3)], lot_nos: ["CRD-2611-A"], result: "passed", report_document_id: null, notes: "Size and colour per AGEB 8 mm.", version: 1, created_at: fromNow(-60 * DAY) },
    { id: fixtureId(ST.inspection, 2), ref: "INS-26-0009", agency: "In-house lab", inspected_on: dayFromNow(-25), lot_ids: [lotId(5)], lot_nos: ["AA-2611-IBC"], result: "conditional", report_document_id: null, notes: "Colour 12 Pt-Co; retest after filtration.", version: 1, created_at: fromNow(-25 * DAY) },
  ];
}
