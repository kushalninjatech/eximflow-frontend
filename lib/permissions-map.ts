/**
 * Role → permissions, mirroring the backend's `app/core/permissions.py` (ROLE_PERMISSIONS). In http mode the
 * permissions come from `GET /me`; this map serves mock mode and the roles screen. Keep it in step with the
 * backend (the unit test checks the enum against schema.d.ts).
 */
import type { Schema } from "@/lib/api/core/typed";

export type Permission = Schema<"Permission">;
export type Role = Schema<"Role">;

export const PERMISSIONS = [
  "tenant:read",
  "tenant:manage",
  "members:manage",
  "audit:read",
  "master:read",
  "master:write",
  "trade:read",
  "trade:write",
  "documents:write",
  "approvals:decide",
  "automations:manage",
  "finance:read",
  "finance:write",
  "integrations:manage",
  "settings:manage",
  "workspace:data",
  "bank:reveal",
  "bank:write",
  "bank:verify",
  "records:archived",
  "documents:finalize",
] as const satisfies readonly Permission[];

const ALL: readonly Permission[] = PERMISSIONS;
const TRADE: readonly Permission[] = ["tenant:read", "master:read", "master:write", "trade:read", "trade:write", "documents:write", "documents:finalize", "approvals:decide"];
const PURCHASING: readonly Permission[] = [...TRADE, "bank:write"];
const FINANCE: readonly Permission[] = ["tenant:read", "master:read", "trade:read", "approvals:decide", "documents:finalize", "finance:read", "finance:write", "bank:reveal", "bank:write", "bank:verify"];
const VIEWER: readonly Permission[] = ["tenant:read", "master:read", "trade:read"];
const ADMIN_EXCLUDED = new Set<Permission>(["finance:write", "workspace:data", "bank:reveal", "bank:verify"]);

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => !ADMIN_EXCLUDED.has(p)),
  sales: TRADE,
  operations: TRADE,
  purchasing: PURCHASING,
  finance: FINANCE,
  viewer: VIEWER,
};

/** Display order on the roles screen (SET-07). */
export const ROLE_ORDER: readonly Role[] = ["owner", "admin", "sales", "operations", "purchasing", "finance", "viewer"];
