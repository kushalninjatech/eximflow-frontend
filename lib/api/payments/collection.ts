import { dayKey } from "@/lib/dates";
import type { CollectionInput, CollectionStatus, InvoiceRow } from "./types";

/** Collection statuses in board order. */
export const COLLECTION: { key: CollectionStatus; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "reminded", label: "Reminded" },
  { key: "promised", label: "Promised to pay" },
  { key: "disputed", label: "Disputed" },
  { key: "on_hold", label: "On hold" },
];

export const COLLECTION_LABEL = Object.fromEntries(COLLECTION.map((c) => [c.key, c.label])) as Record<CollectionStatus, string>;

/**
 * Why an invoice can't be moved to `to` by hand, or null. The board and the mock both use this,
 * so a refused drop and a refused request say the same thing.
 * Nothing here sends anything: a reminder is only sent once its approval is resolved.
 */
export function collectionMoveRefusal(inv: Pick<InvoiceRow, "collection_status">, to: CollectionStatus): string | null {
  if (to === inv.collection_status) return null;
  if (to === "reminded") return "Reminders are sent from Approvals. Approve the drafted reminder there and the invoice moves to Reminded.";
  return null;
}

/** Why a promised date can't be saved, or null. `today` is YYYY-MM-DD in tenant time. */
export function promisedDateProblem(promisedOn: string | undefined, today = dayKey(Date.now())): string | null {
  if (!promisedOn || !/^\d{4}-\d{2}-\d{2}$/.test(promisedOn)) return "Add the date they promised to pay.";
  if (promisedOn < today) return "The promised date can’t be in the past.";
  return null;
}

/** Full check of a status change request (what the backend validates). */
export function collectionInputProblem(inv: Pick<InvoiceRow, "collection_status">, input: CollectionInput, today?: string): string | null {
  return collectionMoveRefusal(inv, input.status) ?? (input.status === "promised" ? promisedDateProblem(input.promised_on, today) : null);
}
