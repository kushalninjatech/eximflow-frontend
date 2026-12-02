/** Deterministic synthetic ids for the documents demo, stable across reloads and tests. */
import { DEMO_IDENTITIES } from "@/lib/auth/demo";

function hash32(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A v4-shaped UUID from a seed ("doc:EXP-0409:CI"). */
export function uid(seed: string): string {
  const hex = [0, 1, 2, 3].map((i) => hash32(seed, Math.imul(i + 1, 0x9e3779b9)).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${"89ab"[parseInt(hex[16], 16) % 4]}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

let counter = 0;
/** A fresh id for records created in the demo (deterministic within a session, unique across calls). */
export function newId(kind: string): string {
  counter += 1;
  return uid(`${kind}:new:${counter}:${Date.now()}`);
}

export const USERS = {
  owner: DEMO_IDENTITIES.demo_owner.userId,
  admin: DEMO_IDENTITIES.demo_admin.userId,
  ops: DEMO_IDENTITIES.demo_ops.userId,
  ops2: DEMO_IDENTITIES.demo_ops2.userId,
  sales: DEMO_IDENTITIES.demo_sales.userId,
  finance: DEMO_IDENTITIES.demo_finance.userId,
} as const;

export const shipmentId = (ref: string) => uid(`shipment:${ref}`);
export const salesOrderId = (ref: string) => uid(`sales_order:${ref}`);
export const quotationId = (ref: string) => uid(`quotation:${ref}`);
export const purchaseOrderId = (ref: string) => uid(`purchase_order:${ref}`);
export const partyId = (key: string) => uid(`party:${key}`);
export const documentId = (key: string) => uid(`document:${key}`);
export const generatedId = (key: string) => uid(`generated:${key}`);
export const templateId = (key: string) => uid(`template:${key}`);
