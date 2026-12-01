"use client";

import { createContext, useContext } from "react";
import type { AuthKind } from "./config";
import type { DemoSubject } from "./demo-subjects";

export type SessionStatus = "loading" | "signed-in" | "signed-out" | "expired";

export interface SessionValue {
  kind: AuthKind;
  status: SessionStatus;
  /** Demo provider only: who is signed in. */
  subject: DemoSubject | null;
  /** Demo provider only: sign in as a seeded demo person (and workspace org). */
  signInDemo: (subject: DemoSubject, org?: string) => void;
  signOut: () => Promise<void>;
  /** Mark the session ended (a 401 from the API); the guard offers "Sign in again". */
  expire: () => void;
}

export const SessionContext = createContext<SessionValue | null>(null);

const signedOut: SessionValue = {
  kind: "demo",
  status: "signed-out",
  subject: null,
  signInDemo: () => {},
  signOut: async () => {},
  expire: () => {},
};

/** The session: status, sign-in/out. Outside a provider (unit tests) it reads "signed-out". */
export function useSession(): SessionValue {
  return useContext(SessionContext) ?? signedOut;
}
