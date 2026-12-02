import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { setApiMode } from "@/lib/api/core/config";
import { etagFor } from "@/lib/api/core/etag";
import { SHIPMENT_IDS } from "@/lib/api/shipment-ops/fixtures";
import { shipmentContext, shipmentVersion } from "@/lib/api/shipment-ops/context";
import { resetShipmentOps } from "@/lib/api/shipment-ops/state";
import { useShipmentOpsEtag } from "@/lib/api/shipment-ops/hooks";
import { bookingsKey, useBookings, useSetCutoff } from "@/lib/api/bookings";
import { containersKey, useAddContent, useContainers } from "@/lib/api/containers";
import { usePackingList, useFinalizePackingList } from "@/lib/api/packing-lists";
import { useShippingInstructions, useSaveShippingInstructions } from "@/lib/api/shipping-instructions";
import { useApproveTransportDraft, useTransportDocuments } from "@/lib/api/transport-documents";
import type { Booking } from "@/lib/api/bookings";
import type { Container } from "@/lib/api/containers";

const S = SHIPMENT_IDS;

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("shipment-ops hooks", () => {
  it("useSetCutoff applies at once, keeps the new ETag, and refetches", async () => {
    const { wrapper, client } = setup();
    const { result } = renderHook(() => ({ list: useBookings(S.s0418), set: useSetCutoff(S.s0418), etag: useShipmentOpsEtag(S.s0418) }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
    const b = result.current.list.data![0];
    const when = new Date(Date.now() + 30 * 3_600_000).toISOString();
    act(() => result.current.set.mutate({ bookingId: b.id, kind: "si", at: when, opts: { ifMatch: etagFor(shipmentVersion(S.s0418)) } }));
    await waitFor(() => expect(client.getQueryData<Booking[]>(bookingsKey(S.s0418))![0].si_cutoff).toBe(when));
    await waitFor(() => expect(result.current.set.isSuccess).toBe(true));
    expect(result.current.etag).toBe(etagFor(shipmentVersion(S.s0418)));
  });

  it("a stale ETag rolls the optimistic change back", async () => {
    const { wrapper, client } = setup();
    const { result } = renderHook(() => ({ list: useBookings(S.s0418), set: useSetCutoff(S.s0418) }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
    const b = result.current.list.data![0];
    act(() => result.current.set.mutate({ bookingId: b.id, kind: "si", at: null, opts: { ifMatch: etagFor(1) } }));
    await waitFor(() => expect(result.current.set.isError).toBe(true));
    expect(result.current.set.error).toMatchObject({ kind: "precondition_failed" });
    expect(client.getQueryData<Booking[]>(bookingsKey(S.s0418))![0].si_cutoff).toBe(b.si_cutoff);
  });

  it("an over-allocation rolls back the optimistic content row", async () => {
    const { wrapper, client } = setup();
    const { result } = renderHook(() => ({ list: useContainers(S.s0418), add: useAddContent(S.s0418) }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));
    const c = result.current.list.data![0];
    act(() => result.current.add.mutate({ containerId: c.id, body: { shipment_line_id: shipmentContext(S.s0418).lines[0].id, packages_count: 5 } }));
    await waitFor(() => expect(result.current.add.isError).toBe(true));
    expect(result.current.add.error).toMatchObject({ code: "over_allocated" });
    expect(client.getQueryData<Container[]>(containersKey(S.s0418))![0].contents).toHaveLength(1);
  });

  it("finalizing the packing list writes the server's answer into the cache", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ pl: usePackingList(S.s0418), fin: useFinalizePackingList(S.s0418) }), { wrapper });
    await waitFor(() => expect(result.current.pl.data?.status).toBe("draft"));
    act(() => result.current.fin.mutate({}));
    await waitFor(() => expect(result.current.fin.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.pl.data).toMatchObject({ status: "final", revision: 1 }));
  });

  it("SI corrections send the SI's own version and mark it as needing a new draft", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ si: useShippingInstructions(S.s0418), save: useSaveShippingInstructions(S.s0418) }), { wrapper });
    await waitFor(() => expect(result.current.si.data?.version).toBe(1));
    act(() => result.current.save.mutate({ body: { special_instructions: "Stow away from heat" } }));
    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
    expect(result.current.si.data).toMatchObject({ version: 2, status: "draft", special_instructions: "Stow away from heat" });
  });

  it("transport document steps apply optimistically", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useTransportDocuments(S.s0415), approve: useApproveTransportDraft(S.s0415) }), { wrapper });
    await waitFor(() => expect(result.current.list.data?.[0].status).toBe("draft"));
    act(() => result.current.approve.mutate({ id: result.current.list.data![0].id }));
    await waitFor(() => expect(result.current.list.data?.[0].status).toBe("draft_approved"));
    await waitFor(() => expect(result.current.approve.isSuccess).toBe(true));
  });
});
