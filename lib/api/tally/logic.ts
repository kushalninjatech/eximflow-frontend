/** Tally (TLY-01): bridge health, mapping checks and sync-log helpers. */
import type { BridgeStatus, SyncLogEntry, TallyMappings, TallyStatus, VoucherKind } from "./api";

export const VOUCHER_LABELS: Record<VoucherKind, string> = { sales_invoice: "Commercial invoices", credit_note: "Credit notes", debit_note: "Debit notes", receipt: "Receipts", bank_charges: "Bank charges", forex_gain_loss: "Exchange gain or loss" };
export const LEDGER_LABELS: Record<keyof TallyMappings["ledgers"], string> = { sales_export: "Export sales", sales_domestic: "Domestic sales", freight: "Freight recovered", insurance: "Insurance recovered", bank_charges: "Bank charges", forex_gain_loss: "Exchange gain or loss", round_off: "Round off" };

/** Minutes after which a silent bridge counts as offline. */
export const BRIDGE_STALE_MINUTES = 10;
/** Retries the bridge makes before a person must look. */
export const MAX_ATTEMPTS = 5;

export function bridgeState(s: Pick<TallyStatus, "bridge">, now = Date.now()): BridgeStatus {
  if (!s.bridge.last_seen_at) return "never_connected";
  return now - Date.parse(s.bridge.last_seen_at) > BRIDGE_STALE_MINUTES * 60_000 ? "offline" : "online";
}

export function bridgeTone(state: BridgeStatus, failed: number): "ok" | "warn" | "block" | "neutral" {
  if (state === "never_connected") return "neutral";
  if (state === "offline") return "block";
  return failed > 0 ? "warn" : "ok";
}

/** Tally names are case-insensitive, at most 99 characters, and can't contain some symbols. */
export function tallyNameError(name: string): string | null {
  if (!name.trim()) return "Enter the name exactly as it is in Tally.";
  if (name.length > 99) return "Tally names have at most 99 characters.";
  if (/[<>"\\]/.test(name)) return "Tally names can't contain < > \" or \\.";
  return null;
}

export function mappingErrors(m: Omit<TallyMappings, "version">): Record<string, string> {
  const e: Record<string, string> = {};
  for (const [k, v] of Object.entries(m.voucher_types)) {
    const err = tallyNameError(v);
    if (err) e[`voucher_types.${k}`] = err;
  }
  for (const [k, v] of Object.entries(m.ledgers)) {
    const err = tallyNameError(v);
    if (err) e[`ledgers.${k}`] = err;
  }
  if (m.party_ledgers === "single") {
    const err = tallyNameError(m.single_party_ledger ?? "");
    if (err) e.single_party_ledger = err;
  }
  return e;
}

export function canRetry(e: Pick<SyncLogEntry, "status" | "attempts">): boolean {
  return e.status === "failed";
}

/** Failed first (oldest problem first), then the rest newest first. */
export function sortLog(entries: readonly SyncLogEntry[]): SyncLogEntry[] {
  const failed = entries.filter((e) => e.status === "failed").sort((a, b) => a.at.localeCompare(b.at));
  const rest = entries.filter((e) => e.status !== "failed").sort((a, b) => b.at.localeCompare(a.at));
  return [...failed, ...rest];
}

/** Group failures by message ("Ledger 'Export Sales' doesn't exist" ×4) so one fix clears many. */
export function failureGroups(entries: readonly SyncLogEntry[]): { message: string; count: number; ids: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const e of entries) if (e.status === "failed") groups.set(e.message ?? "Unknown error", [...(groups.get(e.message ?? "Unknown error") ?? []), e.id]);
  return [...groups].map(([message, ids]) => ({ message, count: ids.length, ids })).sort((a, b) => b.count - a.count);
}

/** The PUT body for mappings the screen loaded (everything but the version). */
export function mappingBody(m: TallyMappings): Omit<TallyMappings, "version"> {
  const { version, ...body } = m;
  void version;
  return body;
}
