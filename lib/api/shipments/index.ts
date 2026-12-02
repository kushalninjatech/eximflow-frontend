/**
 * Shipments (Group H): the shipment record and its status tracks, cargo lines, milestones and tracking, the
 * exception planner, required documents, tasks and messages of a shipment, freight quotes, and the P1 split /
 * merge / duplicate / inland trips / share links / costs. Related reads of customs, money, realisation and
 * documents by shipment are in `./related`.
 *
 *   import { useShipment, useTransitionShipment, shipmentsApi, type ShipmentDetail } from "@/lib/api/shipments";
 *   import { trackLanes, decide, cargoTotals } from "@/lib/api/shipments/logic";
 *
 * The pre-contract layer the current Shipments screens still use lives in `./legacy` until stage 2 replaces them.
 */
export type * from "./types";
export type { ShipmentsApi, WriteOpts, ReadOpts, PageOpts, RelatedPage } from "./api";
export { shipmentsApi } from "./client";
export { httpShipmentsApi } from "./http";
export { mockShipmentsApi, approveShipmentsMockApproval, pendingShipmentApprovals, defaultFreightTerms, defaultInsurance, isoWeekOf, mondayOfIsoWeek } from "./mock/adapter";
export { resetShipmentsMock, setShipmentsMockActor, mutateShipment, recordOf as shipmentMockRecord, recordByRef as shipmentMockByRef, shipmentsDb as shipmentsMockDb } from "./mock/state";
export { SHIPMENT_PARTY_CHOICES, PORTS as SHIPMENT_PORTS, DOCUMENT_TYPES } from "./mock/fixtures";
export { shipmentsKeys, shipmentKeysForEvent, registerShipmentsStream, type ShipmentPart } from "./keys";
export * from "./hooks";
export * from "./related";
export { useShipmentPeople, type Person } from "./people";
