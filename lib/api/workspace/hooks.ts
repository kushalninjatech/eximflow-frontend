"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useSetupMutation } from "@/lib/api/setup/query";
import { workspaceApi } from "./index";
import { isOpen, type BrandKind, type DataRequest, type Tenant, type TenantUpdate } from "./logic";

export const workspaceKeys = {
  all: ["workspace"] as const,
  detail: () => opKey("get_workspace"),
  brand: () => opKey("get_brand"),
  dataRequests: () => opKey("list_data_requests"),
  dataRequest: (id: string) => opKey("get_data_request", { path: { data_request_id: id } }),
  deletion: () => opKey("get_workspace_deletion_request"),
};

export function useWorkspace() {
  return useQuery({ queryKey: workspaceKeys.detail(), queryFn: () => workspaceApi().get(), staleTime: 60_000 });
}

/** Company details save; the cached workspace updates at once and `/me` (which embeds the tenant) refetches. */
export function useUpdateWorkspace() {
  return useSetupMutation({
    mutationFn: (body: TenantUpdate) => workspaceApi().update(body),
    optimistic: [{ key: workspaceKeys.detail(), update: (old, body) => (old ? ({ ...(old as Tenant), ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== null)) } as Tenant) : old) }],
    invalidate: () => [workspaceKeys.all, ["me"], ["audit"]],
  });
}

export function useBrand() {
  return useQuery({ queryKey: workspaceKeys.brand(), queryFn: () => workspaceApi().brand() });
}

export function useUploadBrandImage() {
  return useSetupMutation({
    mutationFn: ({ kind, file }: { kind: BrandKind; file: Blob }) => workspaceApi().putBrandImage(kind, file),
    invalidate: () => [workspaceKeys.all],
  });
}

/** Full workspace exports and deletions (owner). Polls every 3 s while one is being prepared. */
export function useDataRequests(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: workspaceKeys.dataRequests(),
    queryFn: () => workspaceApi().dataRequests(),
    enabled: options.enabled,
    refetchInterval: (q) => ((q.state.data as DataRequest[] | undefined)?.some((r) => r.kind === "export" && isOpen(r)) ? 3000 : false),
  });
}

export function useRequestWorkspaceExport() {
  return useSetupMutation({ mutationFn: () => workspaceApi().requestExport(), invalidate: () => [workspaceKeys.dataRequests()] });
}

export function useDeletionRequest(options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: workspaceKeys.deletion(), queryFn: () => workspaceApi().deletionRequest(), enabled: options.enabled });
}

export function useRequestDeletion() {
  const client = useQueryClient();
  return useSetupMutation({
    mutationFn: (confirmName: string) => workspaceApi().requestDeletion(confirmName),
    onSuccess: (r) => client.setQueryData(workspaceKeys.deletion(), r),
    invalidate: () => [workspaceKeys.dataRequests()],
  });
}

export function useCancelDeletion() {
  return useSetupMutation({
    mutationFn: () => workspaceApi().cancelDeletion(),
    optimistic: [{ key: workspaceKeys.deletion(), update: () => null }],
    invalidate: () => [workspaceKeys.deletion(), workspaceKeys.dataRequests()],
  });
}
