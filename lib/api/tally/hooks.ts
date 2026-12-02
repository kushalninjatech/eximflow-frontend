"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { useCursorList } from "@/lib/api/core/pagination";
import { mapListData, useSetupMutation } from "@/lib/api/setup/query";
import type { SyncLogEntry, SyncStatus, TallyMappings } from "./api";
import { tallyApi } from "./index";

export const tallyKeys = {
  all: ["integrations", "tally"] as const,
  status: () => ["integrations", "tally", "status"] as const,
  mappings: () => ["integrations", "tally", "mappings"] as const,
  log: (status?: SyncStatus) => ["integrations", "tally", "sync-log", status ?? "all"] as const,
};

/** Bridge status; refreshes every 30 s so "Last seen" stays honest. */
export function useTallyStatus() {
  return useQuery({ queryKey: tallyKeys.status(), queryFn: () => tallyApi().status(), refetchInterval: 30_000 });
}

export function useTallyMappings() {
  return useQuery({ queryKey: tallyKeys.mappings(), queryFn: () => tallyApi().mappings() });
}

export function useTallySyncLog(status?: SyncStatus) {
  return useCursorList<SyncLogEntry, { items: SyncLogEntry[]; next_cursor: string | null }>({ queryKey: tallyKeys.log(status), fetchPage: (cursor) => tallyApi().syncLog({ status, cursor }) });
}

export function useSaveTallyMappings() {
  return useSetupMutation({
    mutationFn: ({ current, next }: { current: Pick<TallyMappings, "version">; next: Omit<TallyMappings, "version"> }) => tallyApi().saveMappings(next, etagFor(current.version)),
    invalidate: () => [tallyKeys.mappings()],
  });
}

export function useRetryTallyEntry() {
  return useSetupMutation({
    mutationFn: (entry: SyncLogEntry) => tallyApi().retry(entry.id),
    optimistic: [{ key: ["integrations", "tally", "sync-log"], update: (old, entry) => mapListData<SyncLogEntry>(old, (items) => items.map((e) => (e.id === entry.id ? { ...e, status: "retrying" } : e))) }],
    invalidate: () => [tallyKeys.all],
  });
}

export function useTallySyncNow() {
  return useSetupMutation({ mutationFn: () => tallyApi().syncNow(), invalidate: () => [tallyKeys.all] });
}

export function useCreateBridgeKey() {
  return useSetupMutation({ mutationFn: () => tallyApi().createBridgeKey() });
}
