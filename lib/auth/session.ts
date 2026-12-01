/**
 * Auth port for the web app. Clerk is the chosen provider (backend ADR 0004 / CLAUDE.md);
 * until Clerk keys exist, a fixed demo session is used.
 * TODO(verify): wire @clerk/nextjs `auth().getToken()` here once the Clerk app is created.
 */
export interface SessionUser {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: "owner" | "admin" | "ops" | "finance" | "viewer";
}

export interface SessionTenant {
  id: string;
  name: string;
  initial: string;
  timeZone: string;
  baseCurrency: string;
}

export const demoUser: SessionUser = {
  id: "usr_demo_priya",
  name: "Priya Kapoor",
  initials: "PK",
  email: "priya@meridian.example",
  role: "owner",
};

export const demoTenant: SessionTenant = {
  id: "ten_demo_meridian",
  name: "Meridian Exports",
  initial: "M",
  timeZone: "Asia/Kolkata",
  baseCurrency: "USD",
};

export async function getAccessToken(): Promise<string | null> {
  return null;
}

export function getTenantId(): string | null {
  return demoTenant.id;
}
