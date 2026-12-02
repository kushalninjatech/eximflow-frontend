/**
 * Shared plumbing of the shipment-ops domains (bookings, containers, VGM, packing lists, transport documents,
 * shipping instructions, DG): exact decimals, Rec 20 units, the mock state and the shipment stand-in.
 *
 * ship-core: `shipmentOpsSnapshot(id)` gives the bookings, containers and cut-offs for your mock of
 * `GET /shipments/{id}`; `setShipmentContextSource()` serves your shipments to these mocks; `onShipmentVersion()`
 * keeps the record's ETag in step with sub-resource writes.
 */
export * as decimal from "./decimal";
export * as units from "./units";
export type { Versioned, WriteOpts } from "./adapter";
export { useShipmentOpsEtag, shipmentEtagKey } from "./hooks";
export { shipmentOpsSnapshot, cutoffsRead, resetShipmentOps } from "./state";
export {
  setShipmentContextSource,
  setShipmentContextFallback,
  shipmentContext,
  shipmentVersion,
  onShipmentVersion,
  setShipmentVersion,
  type OpsShipment,
  type OpsParty,
  type OpsPort,
  type OpsLetterOfCredit,
  type ShipmentContextSource,
} from "./context";
export { SHIPMENT_IDS } from "./fixtures";
export { registerShipmentOpsStream } from "./stream";
export { useShipmentFacts, shipmentFactsKey, portZone, mockPartyDirectory, partyFromFacts, type ShipmentFacts } from "./facts";
