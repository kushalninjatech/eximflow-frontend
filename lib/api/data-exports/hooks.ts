"use client";

import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useCursorList } from "@/lib/api/core/pagination";
import { useSetupMutation } from "@/lib/api/setup/query";
import { exportsApi } from "./index";
import { isRunning, type ExportCreate, type ExportJob } from "./logic";

export const exportKeys = {
  all: ["exports"] as const,
  list: () => [...opKey("list_exports"), "infinite"] as const,
  detail: (id: string) => opKey("get_export", { path: { export_id: id } }),
  resources: () => opKey("list_export_resources"),
};

export function useExports() {
  return useCursorList<ExportJob, { items: ExportJob[]; next_cursor?: string | null }>({ queryKey: exportKeys.list(), fetchPage: (cursor) => exportsApi().list({ cursor }) });
}

/** One job, polled every 1.5 s until it is ready or failed (the export toast's progress). */
export function useExportJob(id: string | null | undefined) {
  return useQuery({
    queryKey: exportKeys.detail(id ?? ""),
    queryFn: () => exportsApi().get(id!),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data && isRunning(q.state.data as ExportJob) ? 1500 : false),
  });
}

/** Same key as F0 patterns' `useExportResources`. */
export function useExportResourceList() {
  return useQuery({ queryKey: exportKeys.resources(), queryFn: () => exportsApi().resources(), staleTime: Infinity });
}

export function useCreateExport() {
  return useSetupMutation({ mutationFn: (body: ExportCreate) => exportsApi().create(body), invalidate: () => [exportKeys.all] });
}
