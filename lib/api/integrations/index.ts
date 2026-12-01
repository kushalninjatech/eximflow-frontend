import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, mockLatencyMs, mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { integrationsFixture } from "./fixtures";
import type { ConnectResult, Integration, IntegrationsList } from "./types";

export type * from "./types";

export interface IntegrationsApi {
  list(): Promise<IntegrationsList>;
  /** Start (or redo) a connection. In http mode the backend answers with an OAuth redirect URL. */
  connect(provider: string): Promise<ConnectResult>;
  /** TODO(verify): not in backend brief §5 yet — proposed `DELETE /integrations/{provider}`. */
  disconnect(provider: string): Promise<void>;
  /** TODO(verify): not in backend brief §5 yet — proposed `POST /integrations/{provider}/sync`. */
  sync(provider: string): Promise<Integration>;
  /** TODO(verify): not in backend brief §5 yet — proposed `POST /integrations/{provider}/waitlist`. */
  joinWaitlist(provider: string): Promise<Integration>;
}

const path = (provider: string) => `/integrations/${encodeURIComponent(provider)}`;

const http: IntegrationsApi = {
  list: () => request("/integrations"),
  connect: (provider) =>
    request(`${path(provider)}/connect`, {
      method: "POST",
      body: { return_to: typeof window === "undefined" ? undefined : `${window.location.origin}/integrations?connected=${provider}` },
    }),
  disconnect: (provider) => request(path(provider), { method: "DELETE" }),
  sync: (provider) => request(`${path(provider)}/sync`, { method: "POST" }),
  joinWaitlist: (provider) => request(`${path(provider)}/waitlist`, { method: "POST" }),
};

/* ---------- mock: module-level state so changes persist across refetches ---------- */

let items: Integration[] = integrationsFixture();

/** Test helper: restore the seed data. */
export function resetIntegrationsMock() {
  items = integrationsFixture();
}

/** A believable OAuth round trip: a short "Connecting…" state, then connected. */
const CONNECT_MS = mockLatencyMs > 0 ? 1400 : 0;

function update(provider: string, fn: (i: Integration) => Integration): Integration {
  const found = items.find((i) => i.provider === provider);
  if (!found) mockNotFound(`Integration ${provider}`);
  const next = fn(structuredClone(found));
  items = items.map((i) => (i.provider === provider ? next : i));
  return next;
}

const mock: IntegrationsApi = {
  list: () => mockResponse({ items }),
  async connect(provider) {
    const current = items.find((i) => i.provider === provider);
    if (current?.status === "planned") {
      throw new ApiError({ title: "Not available yet", status: 409, detail: `${current.name} is not available yet. Join the waitlist instead.` });
    }
    await mockResponse(null, CONNECT_MS);
    const integration = update(provider, (i) => ({ ...i, status: "connected", error: null, last_sync: new Date().toISOString() }));
    return mockResponse({ redirect_url: null, integration });
  },
  async disconnect(provider) {
    const current = items.find((i) => i.provider === provider);
    if (current?.built_in) throw new ApiError({ title: "Built in", status: 409, detail: `${current.name} is built in and cannot be disconnected.` });
    update(provider, (i) => ({ ...i, status: "not_connected", last_sync: null, error: null, summary: null }));
    await mockResponse(null);
  },
  async sync(provider) {
    await mockResponse(null, CONNECT_MS / 2);
    const current = items.find((i) => i.provider === provider);
    if (current && current.status !== "connected") {
      throw new ApiError({ title: "Not connected", status: 409, detail: `Connect ${current.name} before syncing.` });
    }
    return mockResponse(update(provider, (i) => ({ ...i, last_sync: new Date().toISOString() })));
  },
  async joinWaitlist(provider) {
    return mockResponse(update(provider, (i) => ({ ...i, waitlisted: true })));
  },
};

export const integrationsApi = pickAdapter({ mock, http });

export const integrationsKeys = {
  all: ["integrations"] as const,
  list: () => [...integrationsKeys.all, "list"] as const,
};

export function useIntegrations() {
  return useQuery({ queryKey: integrationsKeys.list(), queryFn: integrationsApi.list });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: integrationsKeys.all });
}

export function useConnectIntegration() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (provider: string) => integrationsApi.connect(provider),
    onSuccess: (res) => {
      if (res.redirect_url && typeof window !== "undefined") window.location.assign(res.redirect_url);
    },
    onSettled: invalidate,
  });
}

export function useDisconnectIntegration() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (provider: string) => integrationsApi.disconnect(provider), onSettled: invalidate });
}

export function useSyncIntegration() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (provider: string) => integrationsApi.sync(provider), onSettled: invalidate });
}

export function useJoinWaitlist() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (provider: string) => integrationsApi.joinWaitlist(provider), onSettled: invalidate });
}
