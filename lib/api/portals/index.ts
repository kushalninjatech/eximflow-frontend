/**
 * Portals (Group S: POR-02…06) and the workspace's management of outside accounts and their uploads.
 *
 *   import { usePortalSession, usePortalShipments, useRecordMilestone } from "@/lib/api/portals";
 *   import { CAPABILITIES, milestoneIssues, acknowledgeIssues, invoiceState } from "@/lib/api/portals/logic";
 */
export type * from "./types";
export type { PortalsApi } from "./api";
export { portalsApi } from "./adapter";
export { httpPortalsApi } from "./http";
export { mockPortalsApi } from "./mock/adapter";
export { resetPortalsMock, setPortalMockViewer } from "./mock/state";
export { EXTERNAL_USER_IDS, PORTAL_DEMO_VIEWERS } from "./mock/fixtures";
export { portalsKeys, portalEventKeys, registerPortalsStream, PORTAL_STREAM_PREFIXES } from "./keys";
export * from "./hooks";
