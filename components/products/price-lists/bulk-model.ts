/** What the bulk-change and clone dialogs import from the price-list and product domains. */
export { changeSummary, difference, previewBulkUpdate, checkClone } from "@/lib/api/price-lists";
export type { BulkUpdate, PriceListDetail, RoundingMode } from "@/lib/api/price-lists";
export { PRODUCT_CATEGORIES as PRODUCT_CATEGORIES_FOR_BULK } from "@/lib/api/products";
