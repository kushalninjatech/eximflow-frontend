/**
 * Who is acting in mock mode: the signed-in demo person (`setCurrentDemo`), or the demo owner when nobody is
 * (mock mode signs visitors in as `demo_owner`). The AI-layer mocks enforce the API's permission checks with it.
 */
import { currentDemo, DEMO_IDENTITIES } from "@/lib/auth/demo";
import { ROLE_PERMISSIONS, type Permission, type Role } from "@/lib/permissions-map";
import { mockError } from "@/lib/api/core/mock";

export interface MockActor {
  id: string;
  name: string;
  role: Role;
  permissions: readonly Permission[];
}

export function mockActor(): MockActor {
  const identity = currentDemo()?.identity ?? DEMO_IDENTITIES.demo_owner;
  return { id: identity.userId, name: identity.name, role: identity.role, permissions: ROLE_PERMISSIONS[identity.role] };
}

/** Throw the API's 403 unless the actor holds `permission`. */
export function requirePermission(permission: Permission): MockActor {
  const actor = mockActor();
  if (!actor.permissions.includes(permission)) throw mockError(403, "Your role doesn't allow this.", { code: "forbidden", permission }, "Forbidden");
  return actor;
}

/** Deterministic UUID-shaped ids for fixtures: `fixtureId(0xa1, 7)` → "a1000000-0000-4000-8000-000000000007". */
export function fixtureId(kind: number, n: number): string {
  return `${kind.toString(16).padStart(2, "0")}000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

/** A fresh UUID for records created in the mock. */
export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : fixtureId(0xff, Math.floor(Math.random() * 1e12));
}

/** Names of the demo team by user id, for "approved by Priya". */
export function personName(userId: string | null | undefined): string | null {
  if (!userId) return null;
  return Object.values(DEMO_IDENTITIES).find((d) => d.userId === userId)?.name ?? null;
}
