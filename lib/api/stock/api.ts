/**
 * The stock domain's interface: goods receipts (GRN-01), stock and lots (STK-01/02), allocations (STK-03),
 * inspections (QC-01) and CoA results (QC-02). Every endpoint is MOCK: none are in openapi.json yet.
 */
import type { WriteOptions } from "@/lib/api/products/api";
import type {
  AllocationCreate,
  GoodsReceipt,
  GoodsReceiptCreate,
  Inspection,
  InspectionCreate,
  LotAllocation,
  LotCreate,
  LotDetail,
  LotQuery,
  LotUpdate,
  Page,
  ReceiptQuery,
  StockQuery,
  StockRow,
  Warehouse,
  Lot,
} from "./types";

export interface StockApi {
  warehouses(signal?: AbortSignal): Promise<Warehouse[]>;

  receipts(query?: ReceiptQuery, signal?: AbortSignal): Promise<Page<GoodsReceipt>>;
  receipt(id: string, signal?: AbortSignal): Promise<GoodsReceipt>;
  /** Post a receipt: accepted quantities become lots waiting for QC; rejected ones never enter stock. */
  createReceipt(body: GoodsReceiptCreate, opts?: WriteOptions): Promise<GoodsReceipt>;
  updateReceipt(id: string, body: { notes?: string | null; received_on?: string }, version: number): Promise<GoodsReceipt>;
  /** Undo a receipt (with a reason); refused while its lots are reserved or used. */
  reverseReceipt(id: string, reason: string, version: number): Promise<GoodsReceipt>;

  stock(query?: StockQuery, signal?: AbortSignal): Promise<StockRow[]>;
  lots(query?: LotQuery, signal?: AbortSignal): Promise<Page<Lot>>;
  lot(id: string, signal?: AbortSignal): Promise<LotDetail>;
  /** Opening stock or a found lot (no receipt). */
  createLot(body: LotCreate, opts?: WriteOptions): Promise<LotDetail>;
  updateLot(id: string, body: LotUpdate, version: number): Promise<LotDetail>;
  allocate(lotId: string, body: AllocationCreate, opts?: WriteOptions): Promise<LotDetail>;
  deallocate(lotId: string, allocationId: string): Promise<LotDetail>;

  inspections(query?: { lot_id?: string | null }, signal?: AbortSignal): Promise<Inspection[]>;
  /** Record an inspection; its result sets the lots' QC status. */
  createInspection(body: InspectionCreate, opts?: WriteOptions): Promise<Inspection>;
}
