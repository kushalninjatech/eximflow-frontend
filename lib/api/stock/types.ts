/**
 * Goods receipts, stock, lots, allocations, inspections and certificates of analysis (GRN-01, STK-01…03,
 * QC-01, QC-02). None of these are in openapi.json yet (API_PLAN §6 lists them as new, phase P1), so every type
 * here is hand-written to the plan and every endpoint is MOCK. Quantities are decimal strings with a unit.
 */

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  /** A warehouse we run, or a supplier's factory where containers are stuffed. */
  kind: "warehouse" | "factory";
  country: string;
  city: string;
}

export type GoodsReceiptStatus = "posted" | "reversed";

export interface GoodsReceiptLine {
  id: string;
  purchase_order_line_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  unit: string;
  received_qty: string;
  accepted_qty: string;
  rejected_qty: string;
  rejection_reason: string | null;
  /** The lot the accepted quantity went into (null when nothing was accepted). */
  lot_id: string | null;
  lot_no: string | null;
  batch_no: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
}

export interface GoodsReceipt {
  id: string;
  ref: string;
  purchase_order_id: string;
  purchase_order_ref: string;
  supplier_id: string;
  supplier_name: string;
  warehouse_id: string;
  warehouse_name: string;
  received_on: string;
  status: GoodsReceiptStatus;
  reversal_reason: string | null;
  notes: string | null;
  lines: GoodsReceiptLine[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface GoodsReceiptLineIn {
  purchase_order_line_id: string;
  received_qty: string;
  accepted_qty: string;
  rejected_qty: string;
  rejection_reason?: string | null;
  /** Generated from the receipt when left empty. */
  lot_no?: string | null;
  batch_no?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
}

export interface GoodsReceiptCreate {
  purchase_order_id: string;
  warehouse_id: string;
  received_on: string;
  notes?: string | null;
  lines: GoodsReceiptLineIn[];
}

export type QcStatus = "pending" | "passed" | "failed" | "on_hold";

/** A test result against a product specification (QC-02). */
export interface CoaResult {
  spec_id: string;
  /** Numeric result as a decimal string, or null for a textual one. */
  value: string | null;
  text_value: string | null;
}

export interface Lot {
  id: string;
  lot_no: string;
  batch_no: string | null;
  product_id: string;
  sku: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  unit: string;
  quantity_received: string;
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_free: string;
  mfg_date: string | null;
  expiry_date: string | null;
  qc_status: QcStatus;
  coa_document_id: string | null;
  goods_receipt_id: string | null;
  goods_receipt_ref: string | null;
  supplier_name: string | null;
  results: CoaResult[];
  version: number;
  created_at: string;
  updated_at: string;
}

export type MovementKind = "receipt" | "reversal" | "allocation" | "release" | "dispatch" | "adjustment" | "qc";

export interface LotMovement {
  id: string;
  at: string;
  kind: MovementKind;
  /** Signed change to on-hand (receipt +, dispatch −) or to reserved (allocation +, release −). */
  quantity: string;
  ref: string | null;
  note: string | null;
}

export type AllocationSubject = "sales_order" | "shipment";

export interface LotAllocation {
  id: string;
  lot_id: string;
  subject_type: AllocationSubject;
  subject_id: string;
  subject_ref: string;
  quantity: string;
  unit: string;
  created_at: string;
}

export interface LotDetail extends Lot {
  movements: LotMovement[];
  allocations: LotAllocation[];
}

export interface LotCreate {
  product_id: string;
  warehouse_id: string;
  lot_no: string;
  batch_no?: string | null;
  quantity: string;
  unit?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  qc_status?: QcStatus;
}

export interface LotUpdate {
  batch_no?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  qc_status?: QcStatus;
  coa_document_id?: string | null;
  results?: CoaResult[];
}

export interface AllocationCreate {
  subject_type: AllocationSubject;
  subject_id: string;
  quantity: string;
}

/** One product's stock across lots and warehouses (STK-01). */
export interface StockRow {
  product_id: string;
  sku: string;
  product_name: string;
  unit: string;
  on_hand: string;
  reserved: string;
  free: string;
  lots: number;
  earliest_expiry: string | null;
  /** On-hand quantity in lots past expiry. */
  expired: string;
  /** On-hand quantity waiting for QC or on hold. */
  not_released: string;
  warehouses: string[];
}

export type InspectionResult = "passed" | "failed" | "conditional";

export interface Inspection {
  id: string;
  ref: string;
  agency: string;
  inspected_on: string;
  lot_ids: string[];
  lot_nos: string[];
  result: InspectionResult;
  report_document_id: string | null;
  notes: string | null;
  version: number;
  created_at: string;
}

export interface InspectionCreate {
  agency: string;
  inspected_on: string;
  lot_ids: string[];
  result: InspectionResult;
  report_document_id?: string | null;
  notes?: string | null;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface LotQuery {
  q?: string | null;
  product_id?: string | null;
  warehouse_id?: string | null;
  qc_status?: QcStatus | null;
  /** Lots expiring within this many days (and already expired). */
  expiring_within_days?: number | null;
  include_empty?: boolean;
  cursor?: string | null;
  limit?: number | null;
}

export interface StockQuery {
  q?: string | null;
  warehouse_id?: string | null;
  include_empty?: boolean;
}

export interface ReceiptQuery {
  purchase_order_id?: string | null;
  warehouse_id?: string | null;
  status?: GoodsReceiptStatus | null;
  cursor?: string | null;
  limit?: number | null;
}
