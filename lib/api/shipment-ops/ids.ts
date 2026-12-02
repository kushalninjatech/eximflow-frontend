/**
 * Synthetic UUIDs for the shipment-ops fixtures and mock writes. The schema types ids as `format: uuid`, so the
 * mocks hand out real-looking UUIDs: `uid("c0a1", 3)` → "c0a10000-0000-4000-a000-000000000003". The first four
 * hex characters tell the kind apart when reading test output.
 */
export const KIND = {
  shipment: "5a1e",
  party: "9a77",
  contact: "c0c7",
  product: "9d0c",
  line: "11e0",
  booking: "b00c",
  rollover: "b011",
  container: "c0a1",
  content: "c0e7",
  vgm: "7a90",
  transportDocument: "bd0c",
  document: "d0c0",
  generated: "9e0d",
  approval: "a990",
  message: "3e55",
  outbox: "0b0c",
  packingList: "9ac1",
  packageRow: "9ac6",
  lc: "1c00",
  dgDeclaration: "d9d0",
} as const;

export type IdKind = keyof typeof KIND;

export function uid(kindOrHex: IdKind | string, n: number): string {
  const hex = (KIND as Record<string, string>)[kindOrHex] ?? kindOrHex;
  return `${hex.padEnd(8, "0").slice(0, 8)}-0000-4000-a000-${String(n).padStart(12, "0")}`;
}

let seq = 9000;

/** A new id for a mock write (unique within the session). */
export function newId(kind: IdKind): string {
  seq += 1;
  return uid(kind, seq);
}
