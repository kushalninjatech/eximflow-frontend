/**
 * Live updates for reports. Report data is derived from almost every domain, so trade and money events refetch
 * open reports (`["reports", "data"]`) and dashboards; schedule, dashboard, view and export events refetch their
 * own lists. Registered once on import of `lib/api/reports`.
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { QueryKey } from "@tanstack/react-query";

/** Event prefixes whose records feed reports. */
export const REPORT_SOURCE_EVENTS = [
  "shipment.",
  "booking.",
  "container.",
  "sales_order.",
  "quotation.",
  "invoice.",
  "payment.",
  "document.",
  "letter_of_credit.",
  "realisation_certificate.",
  "inward_remittance.",
  "incentive.",
  "customs_declaration.",
  "licence.",
  "fx_rate.",
] as const;

export const REPORT_STREAM_RULES: readonly [string, QueryKey[]][] = [
  ...REPORT_SOURCE_EVENTS.map((p): [string, QueryKey[]] => [p, [["reports", "data"], ["reports", "summary"]]]),
  ["report_schedule.", [["report-schedules"], ["reports", "catalogue"]]],
  ["dashboard.", [["dashboards"]]],
  ["saved_view.", [["saved-views"], ["reports", "catalogue"]]],
  ["export.", [["reports", "exports"]]],
];

/** The keys an event type refetches (tests and the registry use the same rules). */
export function reportKeysForEvent(type: string): QueryKey[] {
  return REPORT_STREAM_RULES.filter(([p]) => type.startsWith(p)).flatMap(([, keys]) => keys);
}

let registered = false;
export function registerReportsStream(): void {
  if (registered) return;
  registered = true;
  for (const [prefix, keys] of REPORT_STREAM_RULES) registerStreamInvalidation(prefix, () => keys);
}
