"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { authKind } from "./config";
import { DemoSession } from "./demo-session";

const ClerkSession = dynamic(() => import("./clerk-session"), { ssr: true });

/**
 * The auth seam (plan §2): one SessionContext, two providers. Clerk when its key is configured, the demo
 * sign-in otherwise. Screens use `useSession()`, `useMe()` and `usePermission()`, never a provider directly.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  return authKind === "clerk" ? <ClerkSession>{children}</ClerkSession> : <DemoSession>{children}</DemoSession>;
}
