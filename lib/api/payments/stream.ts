/**
 * Live updates for money. Operation keys start with each path's first segment ("invoices", "payments", "irms",
 * "realisations", "ebrcs", "incentives", "reminders"), while the stream's default rule refreshes the subject's
 * domain from DOMAIN_OF. These rules add the derived data each event touches (an allocation changes invoices,
 * the summary, ageing and realisations) and a toast only where a person is needed.
 */
import type { QueryKey } from "@tanstack/react-query";
import { registerStreamAttention, registerStreamInvalidation } from "@/lib/api/stream/registry";
import { AFFECTS } from "./keys";

/** Event type prefix → the kind of money record whose dependants it refreshes. */
export const MONEY_EVENT_KINDS: Readonly<Record<string, keyof typeof AFFECTS>> = {
  "invoice.": "invoice",
  "invoice_note.": "invoice_note",
  "payment.reminder": "reminder",
  "payment.": "payment",
  "payments.": "settings",
  "realisation.": "realisation",
  "realisation_request.": "p1",
  "remittance.": "remittance",
  "certificates.": "certificate",
  "incentive.": "incentive",
  "fx_rate.": "payment",
  "fx_contract.": "p1",
  "vendor_bill.": "p1",
  "scrip.": "p1",
  "licence.": "p1",
};

/** Every key an event refreshes (the most specific prefix wins). */
export function moneyKeysFor(type: string): QueryKey[] {
  const prefix = Object.keys(MONEY_EVENT_KINDS)
    .filter((p) => type.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? [...(AFFECTS[MONEY_EVENT_KINDS[prefix]] ?? [])] : [];
}

let registered = false;

export function registerMoneyStream(): void {
  if (registered) return;
  registered = true;
  for (const prefix of Object.keys(MONEY_EVENT_KINDS)) {
    registerStreamInvalidation(prefix, (e) => moneyKeysFor(e.type));
  }
  registerStreamAttention("payment.auto_allocated", () => ({ text: "A payment was matched for you. Check it in Receipts.", tone: "info", href: "/payments/receipts" }));
  registerStreamAttention("incentive.amendment_drafted", () => ({ text: "A correction request for the customs broker is waiting for your approval.", tone: "info", href: "/approvals" }));
}
