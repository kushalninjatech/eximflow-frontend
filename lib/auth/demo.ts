/**
 * Demo sign-in (development and mock mode). Subjects match the backend's seeded demo workspace
 * (`app/seed/demo_data.py`); the bearer is the backend's fake-auth token `fake:<org>:<subject>`.
 * All names and emails are invented.
 */
import type { Schema } from "@/lib/api/core/typed";
import { DEMO_ORG, demoToken } from "./token";

export type Role = Schema<"Role">;

export const DEMO_SUBJECTS = ["demo_owner", "demo_admin", "demo_ops", "demo_ops2", "demo_sales", "demo_purchasing", "demo_finance", "demo_viewer"] as const;
export type DemoSubject = (typeof DEMO_SUBJECTS)[number];

export interface DemoIdentity {
  subject: DemoSubject;
  userId: string;
  name: string;
  email: string;
  role: Role;
}

const uuid = (n: number) => `0190f0d4-7c1a-7000-8000-${String(n).padStart(12, "0")}`;

export const DEMO_IDENTITIES: Record<DemoSubject, DemoIdentity> = {
  demo_owner: { subject: "demo_owner", userId: uuid(1), name: "Asha Mehta", email: "asha@meridian-exports.example", role: "owner" },
  demo_admin: { subject: "demo_admin", userId: uuid(2), name: "Vikram Rao", email: "vikram@meridian-exports.example", role: "admin" },
  demo_ops: { subject: "demo_ops", userId: uuid(3), name: "Priya Nair", email: "priya@meridian-exports.example", role: "operations" },
  demo_ops2: { subject: "demo_ops2", userId: uuid(4), name: "Rahul Desai", email: "rahul@meridian-exports.example", role: "operations" },
  demo_sales: { subject: "demo_sales", userId: uuid(5), name: "Kiran Shah", email: "kiran@meridian-exports.example", role: "sales" },
  demo_purchasing: { subject: "demo_purchasing", userId: uuid(6), name: "Arjun Pillai", email: "arjun@meridian-exports.example", role: "purchasing" },
  demo_finance: { subject: "demo_finance", userId: uuid(7), name: "Meera Iyer", email: "meera@meridian-exports.example", role: "finance" },
  demo_viewer: { subject: "demo_viewer", userId: uuid(8), name: "Neha Kulkarni", email: "neha@meridian-exports.example", role: "viewer" },
};

export const DEMO_WORKSPACES = [
  { tenantId: "0190f0d4-7c1a-7000-9000-000000000001", org: DEMO_ORG, name: "Meridian Exports", slug: "meridian-exports-demo", country: "IN", timezone: "Asia/Kolkata", currency: "INR", locale: "en-IN" },
  { tenantId: "0190f0d4-7c1a-7000-9000-000000000002", org: "org_demo_nordhafen", name: "Nordhafen Handel", slug: "nordhafen-handel-demo", country: "DE", timezone: "Europe/Berlin", currency: "EUR", locale: "de-DE" },
] as const;

export const DEMO_SUBJECT_COOKIE = "ef_demo_subject";
export const DEMO_ORG_COOKIE = "ef_demo_org";

export function isDemoSubject(v: unknown): v is DemoSubject {
  return typeof v === "string" && (DEMO_SUBJECTS as readonly string[]).includes(v);
}

/** The subject in a demo token, or null. */
export function subjectOfToken(token: string | null | undefined): DemoSubject | null {
  const parts = (token ?? "").split(":");
  return parts.length === 3 && parts[0] === "fake" && isDemoSubject(parts[2]) ? parts[2] : null;
}

let current: { subject: DemoSubject; org: string } | null = null;

/** The demo identity signed in now (mock adapters read it to answer /me as that person). */
export function currentDemo(): { identity: DemoIdentity; org: string; token: string } | null {
  if (!current) return null;
  return { identity: DEMO_IDENTITIES[current.subject], org: current.org, token: demoToken(current.subject, current.org) };
}

export function setCurrentDemo(subject: DemoSubject | null, org: string = DEMO_ORG): void {
  current = subject ? { subject, org } : null;
}
