import type { Schema } from "@/lib/api/core/typed";

/** The workspace's own list entries on top of the standard reference lists (SET-10, P1). */
export type MasterListKind = "units" | "package_types" | "ports";

export type UnitKind = Schema<"UnitKind">;
export type PortFunction = Schema<"PortFunction">;

/** What a custom place is: places that are not in UN/LOCODE but goods move through. */
export type PlaceKind = "icd" | "cfs" | "terminal" | "warehouse" | "border";

/**
 * One custom entry. Not in openapi.json yet (API_PLAN: `GET/POST /master-lists/{kind}`,
 * `PATCH/DELETE /master-lists/{kind}/{id}`); this shape is ours until the backend publishes it.
 * The fields of the other kinds stay null.
 */
export interface MasterEntry {
  id: string;
  kind: MasterListKind;
  /** Unique within the kind and never one of the standard codes (UN/ECE Rec 20/21, UN/LOCODE). */
  code: string;
  name: string;
  notes: string | null;
  /* units */
  unit_kind: UnitKind | null;
  symbol: string | null;
  /** Standard unit it converts to (`KGM`), with the exact decimal factor: 1 entry = factor × base. */
  base_code: string | null;
  factor_to_base: string | null;
  /* package types: outer size in cm and empty weight in kg, decimal strings */
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  tare_kg: string | null;
  /* ports and places */
  country_code: string | null;
  subdivision: string | null;
  place_kind: PlaceKind | null;
  /** The UN/LOCODE port this place feeds (prints as "via INNSA"). */
  nearest_port: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export type MasterEntryInput = Pick<MasterEntry, "code" | "name"> &
  Partial<Pick<MasterEntry, "notes" | "unit_kind" | "symbol" | "base_code" | "factor_to_base" | "length_cm" | "width_cm" | "height_cm" | "tare_kg" | "country_code" | "subdivision" | "place_kind" | "nearest_port">>;

export interface MasterListsApi {
  list(kind: MasterListKind, query?: { include_archived?: boolean }): Promise<{ items: MasterEntry[]; next_cursor: string | null }>;
  create(kind: MasterListKind, body: MasterEntryInput, opts?: { idempotencyKey?: string }): Promise<MasterEntry>;
  update(kind: MasterListKind, id: string, body: Partial<MasterEntryInput>, ifMatch: string): Promise<MasterEntry>;
  archive(kind: MasterListKind, id: string, ifMatch: string): Promise<void>;
  restore(kind: MasterListKind, id: string): Promise<MasterEntry>;
}
