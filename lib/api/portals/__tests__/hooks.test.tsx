import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { setApiMode } from "@/lib/api/core";
import { keysForEvent } from "@/lib/api/stream";
import { resetShareLinksMock } from "@/lib/api/share-links";
import { SHIPMENTS } from "@/lib/api/risk/mock/world";
import { portalEventKeys, portalsApi, portalsKeys, resetPortalsMock, setPortalMockViewer, usePortalSession, usePortalShipment, useRecordMilestone, useReviewUpload, usePortalUploads } from "../index";
import type { PortalShipmentDetail } from "../types";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetShareLinksMock();
  resetPortalsMock();
  setApiMode("mock");
});
afterEach(() => {
  setApiMode(null);
  setPortalMockViewer(null);
});

describe("portal hooks", () => {
  it("session and a milestone that rolls back when refused", async () => {
    setPortalMockViewer("forwarder");
    const { wrapper, client } = setup();
    const id = SHIPMENTS[1].id;
    const { result } = renderHook(() => ({ me: usePortalSession(), ship: usePortalShipment(id), record: useRecordMilestone(id) }), { wrapper });
    await waitFor(() => expect(result.current.me.data?.user.kind).toBe("forwarder"));
    await waitFor(() => expect(result.current.ship.data).toBeDefined());
    const before = result.current.ship.data!.milestones.find((m) => m.code === "SAILED")?.actual_at ?? null;
    const seen: (string | null | undefined)[] = [];
    const off = client.getQueryCache().subscribe(() => seen.push(client.getQueryData<PortalShipmentDetail>(portalsKeys.shipment(id))?.milestones.find((m) => m.code === "SAILED")?.actual_at));
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await act(async () => {
      await result.current.record.mutateAsync({ code: "SAILED", actual_at: future }).catch(() => undefined);
    });
    off();
    expect(seen).toContain(future);
    expect(client.getQueryData<PortalShipmentDetail>(portalsKeys.shipment(id))?.milestones.find((m) => m.code === "SAILED")?.actual_at ?? null).toBe(before);
  });

  it("reviewing an upload removes it from the pending list", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: usePortalUploads({ status: "received_pending_review" }), review: useReviewUpload() }), { wrapper });
    await waitFor(() => expect(result.current.list.items).toHaveLength(1));
    await act(async () => {
      await result.current.review.mutateAsync({ id: result.current.list.items[0].id, body: { decision: "accept" } });
    });
    await waitFor(() => expect(result.current.list.items).toHaveLength(0));
  });

  it("live events: a portal milestone refreshes the portal, the shipment and public pages", () => {
    expect(portalEventKeys({ type: "shipment.milestone_recorded", subject_type: "shipment", subject_id: "s1", payload: {} })).toEqual([portalsKeys.shipment("s1"), portalsKeys.shipments(), ["public-shares"]]);
    const all = keysForEvent({ id: "1", type: "shipment.milestone_recorded", subject_type: "shipment", subject_id: "s1", payload: {} });
    expect(all).toContainEqual(["shipments"]);
    expect(all).toContainEqual(["public-shares"]);
    expect(portalEventKeys({ type: "external_user.invited", payload: {} })).toEqual([portalsKeys.externalUsers]);
  });
});

describe("portals http adapter", () => {
  beforeEach(() => setApiMode("http"));
  afterEach(() => vi.unstubAllGlobals());

  it("planned paths and multipart uploads", async () => {
    const calls: { url: URL; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: new URL(url), init });
      return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    await portalsApi.listShipments({ phase: "in_transit" });
    expect(calls[0].url.pathname + calls[0].url.search).toBe("/api/v1/portal/shipments?phase=in_transit");
    await portalsApi.uploadShipmentDocument("s1", { kind: "checklist", file: new File(["x"], "c.pdf", { type: "application/pdf" }) });
    expect(calls[1].url.pathname).toBe("/api/v1/portal/shipments/s1/documents");
    expect((calls[1].init.body as FormData).get("kind")).toBe("checklist");
    await portalsApi.acknowledgePurchaseOrder("po1", { decision: "accept", promised_date: "2026-12-20" }, { ifMatch: 'W/"1"' });
    expect(calls[2].url.pathname).toBe("/api/v1/portal/purchase-orders/po1/acknowledge");
    await portalsApi.listExternalUsers({ kind: "cha" });
    expect(calls[3].url.pathname).toBe("/api/v1/workspace/external-users");
  });
});
