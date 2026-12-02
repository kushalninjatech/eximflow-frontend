/**
 * Shipping instructions (Group H: SHP-13): pre-filled draft, corrections, SI document, send to the forwarder.
 *
 *   import { useShippingInstructions, useSendShippingInstructions, siIssues } from "@/lib/api/shipping-instructions";
 */
export type * from "./types";
export { SI_EDITABLE_FIELDS } from "./types";
export type { ShippingInstructionsApi } from "./api";
export { httpShippingInstructionsApi } from "./api";
export { mockShippingInstructionsApi, registerShippingInstructionsMocks, resetSiMock, siRead } from "./mock";
export { shippingInstructionsApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
