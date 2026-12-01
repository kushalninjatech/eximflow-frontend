/** Shipment refs look like EXP-0418 (or IMP-… for imports). Anything else is not a shipment. */
export const SHIPMENT_REF = /^[A-Z]{3}-\d{3,6}$/;

export function normaliseRef(raw: string): string {
  return decodeURIComponent(raw).trim().toUpperCase();
}
