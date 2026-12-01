import { DAY } from "@/lib/api/core/mock";
import type { AgeingBucket, InvoiceGroupBy, PaymentTerms } from "./types";

export const BUCKETS: { key: AgeingBucket; label: string }[] = [
  { key: "not_due", label: "Not due" },
  { key: "overdue_1_30", label: "Overdue 1–30 days" },
  { key: "overdue_31_60", label: "Overdue 31–60 days" },
  { key: "overdue_60_plus", label: "Over 60 days" },
];

export const TERMS_ORDER: PaymentTerms[] = ["Advance", "CAD", "DA 30", "DA 45", "DA 60", "LC 60"];

export const GROUP_LABEL: Record<InvoiceGroupBy, string> = { status: "Collection status", ageing: "Ageing", buyer: "Buyer", terms: "Terms" };

/** Whole days past the due date (0 or negative when not yet due). */
export function daysOverdue(dueAt: string, now = Date.now()): number {
  return Math.floor((now - Date.parse(dueAt)) / DAY);
}

export function bucketFor(days: number): AgeingBucket {
  if (days <= 0) return "not_due";
  if (days <= 30) return "overdue_1_30";
  if (days <= 60) return "overdue_31_60";
  return "overdue_60_plus";
}

/** "26 days late" · "Due in 8 days" · "Due today" · "Not due" (more than 30 days out). */
export function dueLabel(dueAt: string, now = Date.now()): string {
  const late = daysOverdue(dueAt, now);
  if (late > 0) return `${late} ${late === 1 ? "day" : "days"} late`;
  const left = Math.ceil((Date.parse(dueAt) - now) / DAY);
  if (left <= 0) return "Due today";
  if (left <= 30) return `Due in ${left} ${left === 1 ? "day" : "days"}`;
  return "Not due";
}
