"use client";

/**
 * Clerk adapter (production): organisations = workspaces. Loaded only when NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is
 * set (lib/auth/provider.tsx imports it lazily), so the demo build never ships Clerk's client.
 */
import { ClerkProvider, useAuth, useClerk } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CLERK_PUBLISHABLE_KEY, SIGN_IN_PATH } from "./config";
import { onUnauthenticated, setTokenSource } from "./token";
import { SessionContext, type SessionValue } from "./session-context";

function Bridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const clerk = useClerk();
  const qc = useQueryClient();
  const [expired, setExpired] = useState(false);

  useEffect(() => setTokenSource(async () => (isSignedIn ? await getToken() : null)), [isSignedIn, getToken]);
  useEffect(() => onUnauthenticated(() => setExpired(true)), []);

  const value = useMemo<SessionValue>(
    () => ({
      kind: "clerk",
      status: !isLoaded ? "loading" : expired ? "expired" : isSignedIn ? "signed-in" : "signed-out",
      subject: null,
      signInDemo: () => {},
      signOut: async () => {
        qc.clear();
        await clerk.signOut({ redirectUrl: SIGN_IN_PATH });
      },
      expire: () => setExpired(true),
    }),
    [isLoaded, isSignedIn, expired, clerk, qc],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export default function ClerkSession({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} signInUrl={SIGN_IN_PATH}>
      <Bridge>{children}</Bridge>
    </ClerkProvider>
  );
}
