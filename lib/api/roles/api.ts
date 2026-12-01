import type { Schema } from "@/lib/api/core/typed";
import type { Permission, Role } from "./logic";

export type RoleInfo = Schema<"RoleRead">;

/** Fields a custom role can hide (ADR 0025 cost visibility, extended in P1). */
export type HiddenField = "costs" | "margins" | "supplier_identity" | "bank_details";

/**
 * A custom role (SET-07, P1). Not in openapi.json yet (API_PLAN §2: `POST /roles`, `PATCH/DELETE /roles/{id}`),
 * so this shape is ours until the backend publishes it.
 */
export interface CustomRole {
  id: string;
  label: string;
  description: string;
  /** The fixed role it starts from; members holding it act as this role on the server until P1 ships. */
  based_on: Exclude<Role, "owner">;
  permissions: Permission[];
  hidden_fields: HiddenField[];
  member_count: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export type CustomRoleInput = Pick<CustomRole, "label" | "description" | "based_on" | "permissions" | "hidden_fields">;

export interface RolesApi {
  /** The fixed roles with their permissions and member counts (`GET /roles`). */
  list(): Promise<RoleInfo[]>;
  customRoles(): Promise<CustomRole[]>;
  createCustomRole(body: CustomRoleInput): Promise<CustomRole>;
  updateCustomRole(id: string, body: Partial<CustomRoleInput>, ifMatch: string): Promise<CustomRole>;
  archiveCustomRole(id: string, ifMatch: string): Promise<void>;
}
