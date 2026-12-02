/**
 * Share links (SHP-21 dialog on a shipment, POR-01 public page at `/s/[token]`).
 *
 *   import { useShareLinks, useCreateShareLink, usePublicShare } from "@/lib/api/share-links";
 *   import { validateShareLink, timeline, expiryFromPreset } from "@/lib/api/share-links/logic";
 */
export type * from "./types";
export type { ShareLinksApi } from "./api";
export { shareLinksApi } from "./adapter";
export { httpShareLinksApi } from "./http";
export { mockShareLinksApi } from "./mock/adapter";
export { resetShareLinksMock, DEMO_SHARE_TOKENS } from "./mock/state";
export { shareLinksKeys, shareLinkEventKeys, registerShareLinksStream } from "./keys";
export * from "./hooks";
