/**
 * Pure shipment logic (no I/O, no clock unless passed): status tracks, risk, cargo totals, freight landed cost,
 * milestones, documents and deadlines, the P1 dialogs' guards, and view models.
 *
 *   import { decide, options, trackLanes, cargoTotals, compareQuotes } from "@/lib/api/shipments/logic";
 */
export * from "./tracks";
export * from "./risk";
export * from "./cargo";
export * from "./freight";
export * from "./milestones";
export * from "./documents";
export * from "./planning";
export * from "./view";
export * from "./zones";
export * from "./terms";
export * as dec from "./decimal";
