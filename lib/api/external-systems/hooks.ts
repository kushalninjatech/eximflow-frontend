"use client";

/** External systems hooks: MCP grants, partner connections and their tools, agent endpoints, the call log. */
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useMemo } from "react";
import { etagOf } from "@/lib/api/core/etag";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { useCursorList } from "@/lib/api/core/pagination";
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import { externalSystemsApi } from "./api";
import { connectionStatus, normalizeScopes, summarizeLogs } from "./logic";
import type { AgentEndpoint, ExternalLogEntry, ExternalLogPage, LogQuery, McpGrant, McpGrantUpdate, PartnerConnect, PartnerConnection } from "./types";

export const externalKeys = {
  all: ["external-systems"] as const,
  grants: () => ["external-systems", "grants"] as const,
  partners: () => ["external-systems", "partners"] as const,
  endpoints: () => ["external-systems", "endpoints"] as const,
  logs: (q: LogQuery) => ["external-systems", "logs", { connector_id: q.connector_id ?? null, connector_type: q.connector_type ?? null, status: q.status ?? null }] as const,
};

registerStreamInvalidation("external_system.", () => [externalKeys.all]);

export const useMcpGrants = () => useQuery({ queryKey: externalKeys.grants(), queryFn: () => externalSystemsApi.grants() });
export const usePartnerConnections = () => useQuery({ queryKey: externalKeys.partners(), queryFn: () => externalSystemsApi.partners() });
export const useAgentEndpoints = () => useQuery({ queryKey: externalKeys.endpoints(), queryFn: () => externalSystemsApi.endpoints() });

export const usePartnerCandidates = (enabled = true) => useQuery({ queryKey: ["external-systems", "candidates"], queryFn: () => externalSystemsApi.partnerCandidates(), enabled, staleTime: 5 * 60_000 });

export function useExternalLogs(q: LogQuery = {}) {
  const list = useCursorList<ExternalLogEntry, ExternalLogPage>({ queryKey: externalKeys.logs(q), fetchPage: (cursor) => externalSystemsApi.logs({ ...q, cursor, limit: q.limit ?? 50 }) });
  const summary = useMemo(() => summarizeLogs(list.items), [list.items]);
  return { ...list, summary };
}

/** A write to one row of a list, optimistic, rolled back on error (412 included). */
function useRowWrite<T extends { id: string; version: number }, V>(listKey: QueryKey, run: (row: T | undefined, v: V) => Promise<T>, optimistic: (row: T, v: V) => T, rowId: (v: V) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => run(qc.getQueryData<T[]>(listKey)?.find((r) => r.id === rowId(v)), v),
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: listKey });
      const before = qc.getQueryData<T[]>(listKey);
      if (before) qc.setQueryData<T[]>(listKey, before.map((r) => (r.id === rowId(v) ? optimistic(r, v) : r)));
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(listKey, ctx.before);
    },
    onSuccess: (row) => qc.setQueryData<T[]>(listKey, (list) => list?.map((r) => (r.id === row.id ? row : r))),
    onSettled: () => qc.invalidateQueries({ queryKey: externalKeys.all }),
  });
}

export function useUpdateMcpGrant() {
  return useRowWrite<McpGrant, { id: string } & McpGrantUpdate>(
    externalKeys.grants(),
    (row, { id, ...body }) => externalSystemsApi.updateGrant(id, body, row ? etagOf(row) : undefined),
    (row, { scopes, rate_limit_per_minute }) => ({ ...row, scopes: scopes ? normalizeScopes(scopes) : row.scopes, rate_limit_per_minute: rate_limit_per_minute ?? row.rate_limit_per_minute }),
    (v) => v.id,
  );
}

export function useRevokeMcpGrant() {
  return useRowWrite<McpGrant, string>(externalKeys.grants(), (row, id) => externalSystemsApi.revokeGrant(id, row ? etagOf(row) : undefined), (row) => ({ ...row, status: "revoked" }), (id) => id);
}

export function useConnectPartner() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: PartnerConnect) => externalSystemsApi.connectPartner(body, idem.key()),
    onSuccess: () => {
      idem.reset();
      return qc.invalidateQueries({ queryKey: externalKeys.partners() });
    },
  });
}

export function useAuthorizePartner() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => externalSystemsApi.authorizePartner(id), onSuccess: () => qc.invalidateQueries({ queryKey: externalKeys.partners() }) });
}

export function useSetPartnerTool() {
  return useRowWrite<PartnerConnection, { id: string; tool: string; allowed: boolean }>(
    externalKeys.partners(),
    (row, { id, tool, allowed }) => externalSystemsApi.setToolAllowed(id, tool, allowed, row ? etagOf(row) : undefined),
    (row, { tool, allowed }) => {
      const tools = row.tools.map((t) => (t.name === tool ? { ...t, allowed, approved_hash: allowed ? t.schema_hash : t.approved_hash } : t));
      return { ...row, tools, status: connectionStatus({ tools, status: row.status }) };
    },
    (v) => v.id,
  );
}

export function useDisconnectPartner() {
  return useRowWrite<PartnerConnection, string>(externalKeys.partners(), (row, id) => externalSystemsApi.disconnectPartner(id, row ? etagOf(row) : undefined), (row) => ({ ...row, status: "disabled" }), (id) => id);
}

export function useVerifyEndpoint() {
  return useRowWrite<AgentEndpoint, string>(externalKeys.endpoints(), (row, id) => externalSystemsApi.verifyEndpoint(id, row ? etagOf(row) : undefined), (row) => ({ ...row, status: "verified" }), (id) => id);
}

export function useRejectEndpoint() {
  return useRowWrite<AgentEndpoint, { id: string; reason: string }>(
    externalKeys.endpoints(),
    (row, { id, reason }) => externalSystemsApi.rejectEndpoint(id, reason, row ? etagOf(row) : undefined),
    (row, { reason }) => ({ ...row, status: "rejected", reject_reason: reason }),
    (v) => v.id,
  );
}
