/** A shipment route key: its reference (EXP-0418, IMP-0052) or its id (subject links). Anything else is not a shipment. */
export const SHIPMENT_REF = /^[A-Z]{3}-\d{3,6}$/;
export const SHIPMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normaliseRef(raw: string): string {
  const key = decodeURIComponent(raw).trim();
  return SHIPMENT_ID.test(key) ? key.toLowerCase() : key.toUpperCase();
}

export function isShipmentKey(raw: string): boolean {
  const key = normaliseRef(raw);
  return SHIPMENT_REF.test(key) || SHIPMENT_ID.test(key);
}
