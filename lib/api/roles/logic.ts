/**
 * The fixed C0 roles and what each may do, mirrored from the backend (`app/core/permissions.py`,
 * `copy.ROLE_LABELS/ROLE_DESCRIPTIONS/PERMISSION_LABELS`). The server is the authority (`GET /roles`,
 * `GET /me` permissions); this copy drives the mock adapter and lets screens explain a hidden action
 * before the roles list has loaded.
 */
import type { Schema } from "@/lib/api/core/typed";

export type Role = Schema<"Role">;
export type Permission = Schema<"Permission">;

export const ALL_PERMISSIONS: readonly Permission[] = [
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
];

const TRADE: Permission[] = ["tenant:read", "master:read", "master:write", "trade:read", "trade:write", "documents:write", "documents:finalize", "approvals:decide"];
const FINANCE: Permission[] = ["tenant:read", "master:read", "trade:read", "approvals:decide", "documents:finalize", "finance:read", "finance:write", "bank:reveal", "bank:write", "bank:verify"];
const ADMIN_EXCLUDED: Permission[] = ["finance:write", "workspace:data", "bank:reveal", "bank:verify"];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set(ALL_PERMISSIONS),
  admin: new Set(ALL_PERMISSIONS.filter((p) => !ADMIN_EXCLUDED.includes(p))),
  sales: new Set(TRADE),
  operations: new Set(TRADE),
  purchasing: new Set([...TRADE, "bank:write"]),
  finance: new Set(FINANCE),
  viewer: new Set(["tenant:read", "master:read", "trade:read"]),
};

/** Display order on SET-07 and in role pickers. */
export const ROLE_ORDER: readonly Role[] = ["owner", "admin", "sales", "operations", "purchasing", "finance", "viewer"];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  sales: "Sales",
  operations: "Operations",
  purchasing: "Purchasing",
  finance: "Finance",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: "Everything, including billing, workspace export and deletion.",
  admin: "Runs the workspace: settings, users, automations. Doesn't move money or see full bank numbers.",
  sales: "Enquiries, quotations, sales orders and the documents that go with them.",
  operations: "Shipments, bookings, documents and customs.",
  purchasing: "Suppliers, purchase orders and supplier bank details (verified by finance).",
  finance: "Invoices, payments, bank accounts, approvals of money and bank-detail checks.",
  viewer: "Reads everything they're shown; changes nothing.",
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  "tenant:read": "See the workspace",
  "tenant:manage": "Manage the workspace",
  "members:manage": "Invite and manage users",
  "audit:read": "Read the audit log",
  "master:read": "See parties and products",
  "master:write": "Change parties and products",
  "trade:read": "See orders and shipments",
  "trade:write": "Change orders and shipments",
  "documents:write": "Create and change documents",
  "approvals:decide": "Approve or reject actions",
  "automations:manage": "Configure automations",
  "finance:read": "See invoices, payments and costs",
  "finance:write": "Record payments and change money settings",
  "integrations:manage": "Connect email, WhatsApp and other services",
  "settings:manage": "Change company settings",
  "workspace:data": "Export or delete the workspace",
  "bank:reveal": "See full bank account numbers",
  "bank:write": "Add and change party bank accounts",
  "bank:verify": "Verify party bank accounts",
  "records:archived": "See and restore archived records",
  "documents:finalize": "Finalise documents",
  "screening:decide": "Clear or confirm sanctions screening matches",
  "screening:authorise": "Authorise a trade with a confirmed sanctions match",
};

/** Permission groups for the SET-07 matrix (rows grouped under a heading). */
export const PERMISSION_GROUPS: readonly { key: string; label: string; permissions: readonly Permission[] }[] = [
  { key: "workspace", label: "Workspace", permissions: ["tenant:read", "tenant:manage", "settings:manage", "members:manage", "integrations:manage", "audit:read", "workspace:data"] },
  { key: "records", label: "Records", permissions: ["master:read", "master:write", "trade:read", "trade:write", "records:archived"] },
  { key: "documents", label: "Documents", permissions: ["documents:write", "documents:finalize"] },
  { key: "money", label: "Money and banks", permissions: ["finance:read", "finance:write", "bank:reveal", "bank:write", "bank:verify"] },
  { key: "ai", label: "Approvals and automations", permissions: ["approvals:decide", "automations:manage"] },
];

export function permissionsFor(role: Role): ReadonlySet<Permission> {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS.viewer;
}

export function roleCan(role: Role, permission: Permission): boolean {
  return permissionsFor(role).has(permission);
}

/** Supplier costs and margins (ADR 0025): finance or trade writers. */
export function canSeeCosts(perms: ReadonlySet<Permission> | readonly Permission[]): boolean {
  const s = perms instanceof Set ? perms : new Set(perms as readonly Permission[]);
  return s.has("finance:read") || s.has("trade:write");
}

/** Plain words for a 403 that names the missing permission (plan §5.8). */
export function missingPermissionText(permission: Permission): string {
  return `You need the “${PERMISSION_LABELS[permission]}” permission. Ask an owner or admin.`;
}

/** Roles that hold a permission, for "Ask a Finance user or the Owner" hints. */
export function rolesWith(permission: Permission): Role[] {
  return ROLE_ORDER.filter((r) => roleCan(r, permission));
}

/**
 * Who may assign which role (backend `tenant_service`, `access_service`): only an owner makes or
 * changes an owner; everyone with `members:manage` assigns the rest.
 */
export function assignableRoles(actor: Role): Role[] {
  if (!roleCan(actor, "members:manage")) return [];
  return actor === "owner" ? [...ROLE_ORDER] : ROLE_ORDER.filter((r) => r !== "owner");
}

/** Permission diff between two roles (role change preview: "gains … / loses …"). */
export function roleChangeDiff(from: Role, to: Role): { gains: Permission[]; loses: Permission[] } {
  const a = permissionsFor(from);
  const b = permissionsFor(to);
  return {
    gains: ALL_PERMISSIONS.filter((p) => !a.has(p) && b.has(p)),
    loses: ALL_PERMISSIONS.filter((p) => a.has(p) && !b.has(p)),
  };
}
