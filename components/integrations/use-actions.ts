"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import {
  useConnectIntegration,
  useDisconnectIntegration,
  useJoinWaitlist,
  useSyncIntegration,
  type Integration,
} from "@/lib/api/integrations/legacy";
import { useToast } from "@/components/ui/toast";

function useBusy() {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const run = async (provider: string, fn: () => Promise<unknown>) => {
    setBusy((s) => new Set(s).add(provider));
    try {
      await fn();
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(provider);
        return n;
      });
    }
  };
  return [busy, run] as const;
}

/**
 * Connect / reconnect / disconnect / sync / waitlist, with per-provider busy state
 * (several connections can be in flight at once) and toasts for every outcome.
 */
export function useIntegrationActions() {
  const toast = useToast();
  const connectM = useConnectIntegration();
  const disconnectM = useDisconnectIntegration();
  const syncM = useSyncIntegration();
  const waitlistM = useJoinWaitlist();
  const [connecting, runConnect] = useBusy();
  const [syncing, runSync] = useBusy();

  const fail = (e: unknown) => toast(errorMessage(e), { tone: "block" });

  return {
    connecting,
    syncing,
    connect: (i: Integration) =>
      runConnect(i.provider, async () => {
        try {
          const res = await connectM.mutateAsync(i.provider);
          if (!res.redirect_url) toast(`${i.name} ${i.status === "needs_attention" ? "reconnected" : "connected"}`);
        } catch (e) {
          fail(e);
        }
      }),
    sync: (i: Integration) =>
      runSync(i.provider, async () => {
        try {
          await syncM.mutateAsync(i.provider);
          toast(`${i.name} synced`);
        } catch (e) {
          fail(e);
        }
      }),
    disconnect: async (i: Integration) => {
      try {
        await disconnectM.mutateAsync(i.provider);
        toast(`${i.name} disconnected`, { tone: "info" });
        return true;
      } catch (e) {
        fail(e);
        return false;
      }
    },
    disconnecting: disconnectM.isPending,
    joinWaitlist: async (i: Integration) => {
      try {
        await waitlistM.mutateAsync(i.provider);
        toast(`We’ll tell you when ${i.name} is ready`, { tone: "info" });
      } catch (e) {
        fail(e);
      }
    },
  };
}

export type IntegrationActions = ReturnType<typeof useIntegrationActions>;
