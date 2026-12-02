import { DAY, fromNow, HOUR, MIN } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import type { SyncLogEntry, TallyMappings, TallyStatus } from "./api";

export function statusFixture(): TallyStatus {
  return { enabled: true, bridge: { status: "online", version: "1.4.2", machine_name: "ACCOUNTS-PC-02", tally_company: "Meridian Exports Pvt Ltd (2026-27)", last_seen_at: fromNow(-2 * MIN) }, last_sync_at: fromNow(-14 * MIN), next_sync_at: fromNow(16 * MIN), pending: 3, failed: 2, synced_today: 11 };
}

export function mappingsFixture(): TallyMappings {
  return {
    voucher_types: { sales_invoice: "Sales", credit_note: "Credit Note", debit_note: "Debit Note", receipt: "Receipt", bank_charges: "Journal", forex_gain_loss: "Journal" },
    ledgers: { sales_export: "Export Sales (LUT)", sales_domestic: "Sales - Domestic", freight: "Freight Recovered", insurance: "Insurance Recovered", bank_charges: "Bank Charges", forex_gain_loss: "Exchange Fluctuation", round_off: "Round Off" },
    party_ledgers: "per_party",
    single_party_ledger: null,
    cost_centre: "Exports",
    auto_sync: true,
    version: 4,
  };
}

const e = (n: number, ago: number, kind: SyncLogEntry["kind"], ref: string, status: SyncLogEntry["status"], o: Partial<SyncLogEntry> = {}): SyncLogEntry => ({
  id: fixtureId(51, n),
  at: fromNow(-ago),
  kind,
  subject_type: kind === "receipt" ? "payment" : kind === "credit_note" || kind === "debit_note" ? "invoice_note" : kind === "party" ? "party" : "invoice",
  subject_id: fixtureId(52, n),
  subject_ref: ref,
  status,
  attempts: status === "synced" ? 1 : status === "failed" ? 5 : 0,
  tally_voucher_number: status === "synced" ? `${n + 1200}` : null,
  message: null,
  ...o,
});

export function syncLogFixtures(): SyncLogEntry[] {
  return [
    e(1, 14 * MIN, "sales_invoice", "INV/26-27/0211", "synced"),
    e(2, 14 * MIN, "receipt", "RCP-0233", "synced"),
    e(3, 40 * MIN, "sales_invoice", "INV/26-27/0212", "failed", { message: "Ledger 'Hanseatic Chemie GmbH' doesn't exist in Tally." }),
    e(4, 2 * HOUR, "party", "Hanseatic Chemie GmbH", "failed", { message: "Ledger 'Hanseatic Chemie GmbH' doesn't exist in Tally.", subject_type: "party" }),
    e(5, 5 * MIN, "credit_note", "CN/26-27/0007", "pending"),
    e(6, 3 * MIN, "receipt", "RCP-0234", "pending"),
    e(7, 1 * MIN, "bank_charges", "RCP-0234", "pending", { subject_type: "payment" }),
    e(8, 1 * DAY, "sales_invoice", "INV/26-27/0209", "synced"),
    e(9, 1 * DAY + HOUR, "forex_gain_loss", "RCP-0229", "synced", { subject_type: "payment" }),
  ];
}
