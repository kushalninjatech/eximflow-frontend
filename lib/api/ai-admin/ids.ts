/**
 * Deterministic, valid UUIDs for synthetic fixtures (the contract types ids as `format: uuid`, and Purser's
 * citation markers `[[type:<uuid>]]` only match real UUID text). `fixtureUuid("a1", 7)` →
 * "a1000000-0000-4000-8000-000000000007".
 */
export function fixtureUuid(prefix: string, n: number): string {
  const head = prefix.replace(/[^0-9a-f]/gi, "0").toLowerCase().slice(0, 8).padEnd(8, "0");
  return `${head}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

let seq = 0;
/** A fresh UUID for records created in mock mode (crypto when available, a counter otherwise). */
export function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  seq += 1;
  return fixtureUuid("ffff", seq);
}
