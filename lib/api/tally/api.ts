/**
 * Tally (TLY-01). Not in openapi.json yet (API_PLAN §14: `GET /integrations/tally`, `GET/PUT …/mappings`,
 * `GET …/sync-log`, `POST …/sync-log/{id}/retry`, all C7 "new"), so these shapes are ours until the backend
 * publishes them. The Windows bridge (scoped API key) pushes vouchers into Tally and reports back.
 */
export type BridgeStatus = "online" | "offline" | "never_connected";

export interface TallyStatus {
  enabled: boolean;
  bridge: {
    status: BridgeStatus;
    version: string | null;
    machine_name: string | null;
    /** The Tally company the bridge writes to. */
    tally_company: string | null;
    last_seen_at: string | null;
  };
  last_sync_at: string | null;
  next_sync_at: string | null;
  pending: number;
  failed: number;
  synced_today: number;
}

export type VoucherKind = "sales_invoice" | "credit_note" | "debit_note" | "receipt" | "bank_charges" | "forex_gain_loss";

export interface TallyMappings {
  /** EximFlow record → Tally voucher type name, exactly as in Tally. */
  voucher_types: Record<VoucherKind, string>;
  /** Ledgers by purpose ("sales_export" → "Export Sales (LUT)"). */
  ledgers: Record<"sales_export" | "sales_domestic" | "freight" | "insurance" | "bank_charges" | "forex_gain_loss" | "round_off", string>;
  /** One ledger per party (named as the party) or everything to one sundry debtors ledger. */
  party_ledgers: "per_party" | "single";
  single_party_ledger: string | null;
  cost_centre: string | null;
  /** Push automatically as records are finalised, or only when someone clicks "Sync now". */
  auto_sync: boolean;
  version: number;
}

export type SyncStatus = "synced" | "pending" | "failed" | "retrying";

export interface SyncLogEntry {
  id: string;
  at: string;
  kind: VoucherKind | "ledger" | "party";
  subject_type: "invoice" | "invoice_note" | "payment" | "party" | null;
  subject_id: string | null;
  subject_ref: string | null;
  status: SyncStatus;
  attempts: number;
  /** Tally's voucher number once created. */
  tally_voucher_number: string | null;
  message: string | null;
}

export interface TallyApi {
  status(): Promise<TallyStatus>;
  mappings(): Promise<TallyMappings>;
  saveMappings(body: Omit<TallyMappings, "version">, ifMatch: string): Promise<TallyMappings>;
  syncLog(query?: { status?: SyncStatus; cursor?: string | null; limit?: number }): Promise<{ items: SyncLogEntry[]; next_cursor: string | null }>;
  retry(entryId: string): Promise<SyncLogEntry>;
  /** Queue everything pending now ("Sync now"). */
  syncNow(): Promise<TallyStatus>;
  /** A one-time key to pair a newly installed bridge (shown once). */
  createBridgeKey(): Promise<{ key: string; expires_at: string }>;
}
