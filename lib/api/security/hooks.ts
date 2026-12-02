"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { SecurityPolicy, SessionInfo } from "./api";
import { securityApi } from "./index";

export const securityKeys = { policy: ["workspace", "security"] as const, sessions: ["me", "sessions"] as const };

export function useSecurityPolicy() {
  return useQuery({ queryKey: securityKeys.policy, queryFn: () => securityApi().policy() });
}

export function useSaveSecurityPolicy() {
  return useSetupMutation({
    mutationFn: ({ current, next }: { current: SecurityPolicy; next: Pick<SecurityPolicy, "require_two_factor" | "allowed_sign_in" | "session_timeout_hours"> }) => securityApi().savePolicy(next, etagFor(current.version)),
    optimistic: [{ key: securityKeys.policy, update: (old, { next }) => (old ? { ...(old as SecurityPolicy), ...next } : old) }],
    invalidate: () => [securityKeys.policy],
  });
}

export function useSessions() {
  return useQuery({ queryKey: securityKeys.sessions, queryFn: () => securityApi().sessions() });
}

export function useRevokeSession() {
  return useSetupMutation({
    mutationFn: (s: SessionInfo) => securityApi().revokeSession(s.id),
    optimistic: [{ key: securityKeys.sessions, update: (old, s) => removeFrom<SessionInfo>(old, s.id) }],
    invalidate: () => [securityKeys.sessions],
  });
}
