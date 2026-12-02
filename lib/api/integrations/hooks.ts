"use client";

import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useSetupMutation } from "@/lib/api/setup/query";
import { integrationsApi } from "./index";
import type { Integrations, Provider } from "./logic";

export const integrationKeys = { all: ["integrations"] as const, list: () => opKey("list_integrations") };

/** Polls every 5 s while a connection is pending (the person may finish in another tab). */
export function useIntegrations() {
  return useQuery({
    queryKey: integrationKeys.list(),
    queryFn: () => integrationsApi().list(),
    refetchInterval: (q) => ((q.state.data as Integrations | undefined)?.providers.some((p) => p.connections.some((c) => c.status === "pending")) ? 5000 : false),
  });
}

/** Start connecting; the screen opens `redirect_url` (a new tab for OAuth) and calls `useSyncIntegration` on return. */
export function useConnectIntegration() {
  return useSetupMutation({ mutationFn: (provider: Provider) => integrationsApi().connect(provider), invalidate: () => [integrationKeys.all] });
}

export function useSyncIntegration() {
  return useSetupMutation({ mutationFn: (provider: Provider) => integrationsApi().sync(provider), invalidate: () => [integrationKeys.all, ["onboarding"]] });
}

export function useDisconnectIntegration() {
  return useSetupMutation({
    mutationFn: (provider: Provider) => integrationsApi().disconnect(provider),
    optimistic: [
      {
        key: integrationKeys.list(),
        update: (old, provider) => {
          const o = old as Integrations | undefined;
          return o && { providers: o.providers.map((p) => (p.provider === provider ? { ...p, connected: false, connections: p.connections.map((c) => ({ ...c, status: "disconnected" as const })) } : p)) };
        },
      },
    ],
    invalidate: () => [integrationKeys.all, ["onboarding"]],
  });
}
