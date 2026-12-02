/** The price-lists domain's interface (PRL-01…PRL-04, and the lookup QUO-02 uses). */
import type { WriteOptions } from "@/lib/api/products/api";
import type {
  BulkUpdate,
  BulkUpdateResult,
  PriceListClone,
  PriceListCreate,
  PriceListDetail,
  PriceListLinesWrite,
  PriceListPage,
  PriceListQuery,
  PriceListUpdate,
  PriceLookupQuery,
  PriceLookupRead,
} from "./types";

export type { WriteOptions };

export interface PriceListsApi {
  list(query?: PriceListQuery, signal?: AbortSignal): Promise<PriceListPage>;
  get(id: string, signal?: AbortSignal): Promise<PriceListDetail>;
  /** A new list starts as a draft. */
  create(body: PriceListCreate, opts?: WriteOptions): Promise<PriceListDetail>;
  /** Header changes, including status (activating an empty list is 409). */
  update(id: string, body: PriceListUpdate, version: number): Promise<PriceListDetail>;
  /** Replace the whole grid (rows not sent are removed). */
  saveLines(id: string, body: PriceListLinesWrite, version: number): Promise<PriceListDetail>;
  /** Preview (`preview: true`, no version needed) or apply (version required) a bulk price change. */
  bulkUpdate(id: string, body: BulkUpdate, version: number | null): Promise<BulkUpdateResult>;
  clone(id: string, body: PriceListClone, opts?: WriteOptions): Promise<PriceListDetail>;
  archive(id: string, version: number): Promise<void>;
  restore(id: string): Promise<PriceListDetail>;
  /** The price a buyer pays for a product on a date and quantity, and why. */
  lookup(query: PriceLookupQuery, signal?: AbortSignal): Promise<PriceLookupRead>;
}
