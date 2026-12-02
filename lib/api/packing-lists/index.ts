/**
 * The packing-list builder's data (Group H: SHP-11).
 *
 *   import { usePackingList, useSavePackingList, assessPacking, rowTotals } from "@/lib/api/packing-lists";
 */
export type * from "./types";
export type { PackingListsApi } from "./api";
export { httpPackingListsApi } from "./api";
export { mockPackingListsApi, registerPackingListMocks, packingRead, suggestionsFor } from "./mock";
export { packingListsApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
