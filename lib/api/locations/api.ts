import type { Schema } from "@/lib/api/core/typed";

export type LocationKind = "office" | "factory" | "warehouse" | "branch";

/**
 * A branch, factory or warehouse (SET-05, P1). Not in openapi.json yet (API_PLAN §2: `GET/POST /locations`,
 * `PATCH/DELETE /locations/{id}`); this shape is ours until the backend publishes it.
 */
export interface Location {
  id: string;
  kind: LocationKind;
  name: string;
  address: Schema<"Address-Input">;
  /** A tax registration that belongs to this site (India: GSTIN per state). */
  tax_id_type: string | null;
  tax_id: string | null;
  /** The registered office prints on documents. */
  is_registered_office: boolean;
  /** UN/LOCODE of the port or ICD it ships from. */
  default_port: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export type LocationInput = Pick<Location, "kind" | "name" | "address"> & Partial<Pick<Location, "tax_id_type" | "tax_id" | "is_registered_office" | "default_port">>;

export interface LocationsApi {
  list(query?: { include_archived?: boolean; kind?: LocationKind }): Promise<{ items: Location[]; next_cursor: string | null }>;
  create(body: LocationInput, opts?: { idempotencyKey?: string }): Promise<Location>;
  update(id: string, body: Partial<LocationInput>, ifMatch: string): Promise<Location>;
  archive(id: string, ifMatch: string): Promise<void>;
}
