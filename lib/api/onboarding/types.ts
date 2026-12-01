export type ImportKind = "parties" | "products";

/** A field in EximFlow that an imported column can map to. */
export interface TargetField {
  key: string;
  label: string;
  /** How the AI explains this option when a column is ambiguous, e.g. "the notify party". */
  phrase: string;
  required?: boolean;
}

export type MappingStatus = "mapped" | "needs_choice" | "unmapped";

export interface ColumnMapping {
  column: string;
  /** First value from the file, to help the person decide. */
  sample: string | null;
  /** Proposed target key; `null` = don't import. */
  target: string | null;
  /** 0..1 for mapped columns; 0 when a choice is needed. */
  confidence: number;
  status: MappingStatus;
  /** Candidate targets when the column is ambiguous. */
  options: string[];
}

/** `POST /imports` (multipart) → mapping proposal. */
export interface ImportProposal {
  id: string;
  kind: ImportKind;
  file_name: string;
  row_count: number;
  duplicates: number;
  columns: ColumnMapping[];
  targets: TargetField[];
}

/** `POST /imports/{id}/confirm-mapping` */
export interface ImportResult {
  id: string;
  kind: ImportKind;
  imported: number;
  skipped_duplicates: number;
}

export type ChannelProvider = "gmail" | "outlook" | "whatsapp" | "tally";

export interface ChannelConnection {
  provider: ChannelProvider;
  status: "connected" | "not_connected";
  account: string | null;
}

/** A rule pack suggested for the tenant's trade lanes. */
export interface LaneSuggestion {
  id: string;
  name: string;
  documents: string;
  reason: string;
}
