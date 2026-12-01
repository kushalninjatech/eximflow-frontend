"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { authKind } from "./config";
import { DemoSession } from "./demo-session";
import type { DemoSubject } from "./demo-subjects";

const ClerkSession = dynamic(() => import("./clerk-session"), { ssr: true });

/**
 * The auth seam (plan §2): one SessionContext, two providers. Clerk when its key is configured, the demo
 * sign-in otherwise. Screens use `useSession()`, `useMe()` and `usePermission()`, never a provider directly.
 */
export function AuthProvider({ children, demo }: { children: ReactNode; demo?: { subject: DemoSubject | null; org: string | null } }) {
  return authKind === "clerk" ? <ClerkSession>{children}</ClerkSession> : <DemoSession initial={demo}>{children}</DemoSession>;
}
