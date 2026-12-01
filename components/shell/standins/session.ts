// F0-STANDIN: replace with the session from @/lib/auth (AuthProvider, useSession, demo sign-in) and
// permissions from @/lib/permissions once F0 core lands. Keep the shape: user, workspace, workspaces, can().
"use client";

import type { components } from "@/lib/api/schema";
import { createStore, mergeObject } from "./store";

export type Permission = components["schemas"]["Permission"];
export type Role = components["schemas"]["Role"];

export interface DemoUser {
  subject: string;
  name: string;
  initials: string;
  email: string;
  role: Role;
  /** Job title shown under the name. Synthetic. */
  title: string;
  timeZone: string;
}

export interface Workspace {
  id: string;
  name: string;
  initial: string;
  country: string;
  baseCurrency: string;
  timeZone: string;
  status: "active" | "suspended";
  /** Why a suspended workspace is on hold. */
  hold?: "billing" | "admin";
}

const ALL: Permission[] = [
  "tenant:read", "tenant:manage", "members:manage", "audit:read", "master:read", "master:write", "trade:read", "trade:write",
  "documents:write", "approvals:decide", "automations:manage", "finance:read", "finance:write", "integrations:manage",
  "settings:manage", "workspace:data", "bank:reveal", "bank:write", "bank:verify", "records:archived", "documents:finalize",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== "bank:verify"),
  sales: ["tenant:read", "master:read", "master:write", "trade:read", "trade:write", "documents:write"],
  operations: ["tenant:read", "master:read", "trade:read", "trade:write", "documents:write", "documents:finalize", "approvals:decide"],
  purchasing: ["tenant:read", "master:read", "master:write", "trade:read", "trade:write"],
  finance: ["tenant:read", "master:read", "trade:read", "finance:read", "finance:write", "bank:reveal", "approvals:decide", "documents:write"],
  viewer: ["tenant:read", "master:read", "trade:read", "finance:read", "audit:read"],
};

/** Synthetic people in the demo workspace, one per role. */
export const DEMO_USERS: DemoUser[] = [
  { subject: "usr_demo_priya", name: "Priya Kapoor", initials: "PK", email: "priya@meridian.example", role: "owner", title: "Director", timeZone: "Asia/Kolkata" },
  { subject: "usr_demo_omar", name: "Omar Haddad", initials: "OH", email: "omar@meridian.example", role: "admin", title: "Office manager", timeZone: "Asia/Dubai" },
  { subject: "usr_demo_sofia", name: "Sofia Almeida", initials: "SA", email: "sofia@meridian.example", role: "sales", title: "Export sales", timeZone: "Europe/Lisbon" },
  { subject: "usr_demo_arjun", name: "Arjun Mehta", initials: "AM", email: "arjun@meridian.example", role: "operations", title: "Documentation lead", timeZone: "Asia/Kolkata" },
  { subject: "usr_demo_lin", name: "Lin Wei", initials: "LW", email: "lin@meridian.example", role: "purchasing", title: "Purchase executive", timeZone: "Asia/Shanghai" },
  { subject: "usr_demo_amara", name: "Amara Okafor", initials: "AO", email: "amara@meridian.example", role: "finance", title: "Accountant", timeZone: "Africa/Lagos" },
  { subject: "usr_demo_jonas", name: "Jonas Becker", initials: "JB", email: "jonas@auditpartners.example", role: "viewer", title: "External auditor", timeZone: "Europe/Berlin" },
];

export const DEMO_WORKSPACES: Workspace[] = [
  { id: "ten_demo_meridian", name: "Meridian Exports", initial: "M", country: "IN", baseCurrency: "USD", timeZone: "Asia/Kolkata", status: "active" },
  { id: "ten_demo_meridian_fze", name: "Meridian Trading FZE", initial: "M", country: "AE", baseCurrency: "AED", timeZone: "Asia/Dubai", status: "active" },
  { id: "ten_demo_halcyon", name: "Halcyon Foods GmbH", initial: "H", country: "DE", baseCurrency: "EUR", timeZone: "Europe/Berlin", status: "suspended", hold: "billing" },
];

interface SessionState {
  signedIn: boolean;
  subject: string;
  workspaceId: string;
}

const DEFAULT_STATE: SessionState = { signedIn: true, subject: DEMO_USERS[0].subject, workspaceId: DEMO_WORKSPACES[0].id };

export const sessionStore = createStore<SessionState>("ef.demo-session", DEFAULT_STATE, { merge: mergeObject });

export interface ShellSession {
  signedIn: boolean;
  user: DemoUser;
  workspace: Workspace;
  workspaces: Workspace[];
  permissions: ReadonlySet<Permission>;
  can: (p: Permission | Permission[] | undefined) => boolean;
}

const sessions = new Map<string, ShellSession>();

function toSession(s: SessionState): ShellSession {
  const key = `${s.signedIn}|${s.subject}|${s.workspaceId}`;
  const hit = sessions.get(key);
  if (hit) return hit;
  const user = DEMO_USERS.find((u) => u.subject === s.subject) ?? DEMO_USERS[0];
  const workspace = DEMO_WORKSPACES.find((w) => w.id === s.workspaceId) ?? DEMO_WORKSPACES[0];
  const permissions = new Set(ROLE_PERMISSIONS[user.role]);
  const session: ShellSession = {
    signedIn: s.signedIn,
    user,
    workspace,
    workspaces: DEMO_WORKSPACES,
    permissions,
    can: (p) => !p || (Array.isArray(p) ? p.every((x) => permissions.has(x)) : permissions.has(p)),
  };
  sessions.set(key, session);
  return session;
}

export function getSession(): ShellSession {
  return toSession(sessionStore.get());
}

export function useSession(): ShellSession {
  return toSession(sessionStore.use());
}

export function signInDemo(subject: string, workspaceId?: string): void {
  sessionStore.set((s) => ({ signedIn: true, subject, workspaceId: workspaceId ?? s.workspaceId }));
}

export function signOutDemo(): void {
  sessionStore.set((s) => ({ ...s, signedIn: false }));
}

export function switchWorkspace(workspaceId: string): void {
  sessionStore.set((s) => ({ ...s, workspaceId }));
}

/** Who can grant a permission: the people to ask on the "No access" screen. */
export function adminsFor(): DemoUser[] {
  return DEMO_USERS.filter((u) => u.role === "owner" || u.role === "admin");
}
