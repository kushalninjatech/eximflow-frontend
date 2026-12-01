import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/core/errors";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import { keysForEvent } from "@/lib/api/stream/registry";
import {
  resetShipmentsMock,
  shipmentKeysForEvent,
  shipmentsKeys,
  useAddLine,
  useSaveShipmentViewPreference,
  useShipment,
  useShipmentBoard,
  useShipmentList,
  useShipmentRequirements,
  useShipmentTasks,
  useTransitionShipment,
  useUpdateShipment,
  useUpdateShipmentTask,
  useWaiveRequirement,
  withTrackMove,
  type ShipmentDetail,
} from "..";
import { shipmentId } from "../mock/ids";

const S1 = shipmentId(1);
const S2 = shipmentId(2);

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  resetShipmentsMock();
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
afterEach(() => client.clear());

describe("reads", () => {
  it("pages the list and groups the board", async () => {
    const list = renderHook(() => useShipmentList({}, { limit: 8 }), { wrapper });
    await waitFor(() => expect(list.result.current.items).toHaveLength(8));
    expect(list.result.current.hasMore).toBe(true);
    await act(async () => {
      await list.result.current.loadMore();
    });
    await waitFor(() => expect(list.result.current.items).toHaveLength(16));
    const board = renderHook(() => useShipmentBoard({ group_by: "ops" }), { wrapper });
    await waitFor(() => expect(board.result.current.data?.groups?.length).toBeGreaterThan(3));
  });

  it("stays idle without an id", () => {
    const r = renderHook(() => useShipment(null), { wrapper });
    expect(r.result.current.fetchStatus).toBe("idle");
  });
});

describe("optimistic writes", () => {
  it("moves a track at once and keeps the server's answer", async () => {
    const d = renderHook(() => useShipment(S2), { wrapper });
    await waitFor(() => expect(d.result.current.data).toBeDefined());
    const move = renderHook(() => useTransitionShipment(S2), { wrapper });
    act(() => move.result.current.mutate({ track: "shipment", to: "on_hold", reason: "Waiting for the LC amendment" }));
    await waitFor(() => expect(client.getQueryData<ShipmentDetail>(shipmentsKeys.detail(S2))?.status).toBe("on_hold"));
    await waitFor(() => expect(move.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(d.result.current.data?.phase).toBe("on_hold"));
  });

  it("rolls the record back when the server refuses the move", async () => {
    const d = renderHook(() => useShipment(S2), { wrapper });
    await waitFor(() => expect(d.result.current.data).toBeDefined());
    const move = renderHook(() => useTransitionShipment(S2), { wrapper });
    act(() => move.result.current.mutate({ track: "ops", to: "sailed" }));
    await waitFor(() => expect(move.result.current.isError).toBe(true));
    expect((move.result.current.error as ApiError).status).toBe(409);
    expect(client.getQueryData<ShipmentDetail>(shipmentsKeys.detail(S2))?.tracks.ops.state).toBe("booked");
  });

  it("sends the cached version as If-Match, so a stale tab gets the 412", async () => {
    const d = renderHook(() => useShipment(S2), { wrapper });
    await waitFor(() => expect(d.result.current.data).toBeDefined());
    const update = renderHook(() => useUpdateShipment(S2), { wrapper });
    await act(async () => {
      await update.result.current.mutateAsync({ body: { notes: "first" } });
    });
    // Another tab saves; ours still holds the version before it.
    client.setQueryData<ShipmentDetail>(shipmentsKeys.detail(S2), (x) => (x ? { ...x, version: x.version - 1 } : x));
    act(() => update.result.current.mutate({ body: { notes: "second" } }));
    await waitFor(() => expect(update.result.current.isError).toBe(true));
    expect((update.result.current.error as ApiError).kind).toBe("precondition_failed");
  });

  it("adds a line and refreshes the record", async () => {
    const d = renderHook(() => useShipment(S2), { wrapper });
    await waitFor(() => expect(d.result.current.data).toBeDefined());
    const before = d.result.current.data!.version;
    const add = renderHook(() => useAddLine(S2), { wrapper });
    await act(async () => {
      await add.result.current.mutateAsync({ body: { description: "Dye samples", quantity: "5", quantity_unit: "KGM" } });
    });
    await waitFor(() => expect(d.result.current.data?.version).toBe(before + 1));
    expect(d.result.current.data?.lines).toHaveLength(2);
  });

  it("ticks a task at once", async () => {
    const tasks = renderHook(() => useShipmentTasks(S1, { open: true }), { wrapper });
    await waitFor(() => expect(tasks.result.current.items.length).toBeGreaterThan(0));
    const t = tasks.result.current.items.find((x) => x.status === "open")!;
    const tick = renderHook(() => useUpdateShipmentTask(S1), { wrapper });
    act(() => tick.result.current.mutate({ task: t, body: { status: "done" } }));
    await waitFor(() => expect(tick.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(tasks.result.current.items.find((x) => x.id === t.id)).toBeUndefined());
  });

  it("waives at once and rolls back on a refusal", async () => {
    const reqs = renderHook(() => useShipmentRequirements(S1), { wrapper });
    await waitFor(() => expect(reqs.result.current.data).toBeDefined());
    const approved = reqs.result.current.data!.documents.find((x) => x.status === "approved")!;
    const waive = renderHook(() => useWaiveRequirement(S1), { wrapper });
    act(() => waive.result.current.mutate({ code: approved.document_type_code, reason: "Not needed" }));
    await waitFor(() => expect(waive.result.current.isError).toBe(true));
    expect(reqs.result.current.data!.documents.find((x) => x.document_type_code === approved.document_type_code)!.status).toBe("approved");
  });

  it("remembers the list layout at once", async () => {
    const save = renderHook(() => useSaveShipmentViewPreference(), { wrapper });
    act(() => save.result.current.mutate({ layout: "map", group_by: null }));
    await waitFor(() => expect(client.getQueryData<{ layout: string }>(shipmentsKeys.preference())?.layout).toBe("map"));
    await waitFor(() => expect(save.result.current.isSuccess).toBe(true));
  });
});

describe("live updates", () => {
  it("refreshes the shipment when another module records a fact", () => {
    expect(shipmentKeysForEvent({ id: "1", type: "invoice.finalized", subject_type: "invoice", subject_id: "inv", payload: { shipment_id: S1 } })).toEqual([shipmentsKeys.detail(S1), shipmentsKeys.lists()]);
    expect(shipmentKeysForEvent({ id: "2", type: "freight_quote.updated", subject_type: "shipment", subject_id: S1, payload: {} })).toEqual([["freight-quotes"]]);
    // Registered with the stream on import: the default domain key plus ours.
    const keys = keysForEvent({ id: "3", type: "customs_declaration.cleared", subject_type: "customs_declaration", subject_id: "d", payload: { shipment_id: S1 } });
    expect(keys).toEqual(expect.arrayContaining([["customs"], shipmentsKeys.detail(S1)]));
  });

  it("a mock write emits the event other screens listen for", async () => {
    const d = renderHook(() => useShipment(S2), { wrapper });
    await waitFor(() => expect(d.result.current.data).toBeDefined());
    emitMockStreamEvent({ type: "shipment.updated", subject_type: "shipment", subject_id: S2 });
    expect(keysForEvent({ id: "x", type: "shipment.updated", subject_type: "shipment", subject_id: S2, payload: {} })).toEqual(expect.arrayContaining([["shipments"]]));
  });
});

describe("withTrackMove", () => {
  it("changes one lane's state and label", () => {
    const row = { status: "open", tracks: { ops: { state: "booked", label: "Booked", complete: false, since: "x" } } } as unknown as Pick<ShipmentDetail, "tracks" | "status">;
    expect(withTrackMove(row, { track: "ops", to: "cargo_ready" }).tracks.ops).toMatchObject({ state: "cargo_ready", label: "Cargo ready" });
    expect(withTrackMove(row, { track: "shipment", to: "on_hold" }).status).toBe("on_hold");
  });
});
