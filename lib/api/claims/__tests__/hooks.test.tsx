import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError, etagFor, setApiMode } from "@/lib/api/core";
import { keysForEvent } from "@/lib/api/stream";
import { resetRiskMock, setRiskMockActor } from "@/lib/api/risk";
import { claimEventKeys, claimsApi, claimsKeys, resetClaimsMock, useClaim, useClaimBoard, useClaims, useRemoveEvidence, useTransitionClaim, useUpdateClaim } from "../index";
import { claimsSeed } from "../mock/fixtures";
import type { ClaimDetail } from "../types";

const id = (r: string) => claimsSeed().find((c) => c.ref === r)!.id;

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetRiskMock();
  resetClaimsMock();
  setRiskMockActor(null);
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("claims hooks", () => {
  it("useClaims pages; useClaimBoard groups", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useClaims({}, { limit: 4 }), board: useClaimBoard("direction") }), { wrapper });
    await waitFor(() => expect(result.current.list.items).toHaveLength(4));
    expect(result.current.list.hasMore).toBe(true);
    await act(async () => {
      await result.current.list.loadMore();
    });
    await waitFor(() => expect(result.current.list.items).toHaveLength(8));
    await waitFor(() => expect(result.current.board.data?.groups.map((g) => g.key)).toEqual(["received", "filed"]));
  });

  it("a move shows at once and rolls back when the server refuses it", async () => {
    const { wrapper, client } = setup();
    const claimId = id("CLM-2026-0033");
    const { result } = renderHook(() => ({ claim: useClaim(claimId), move: useTransitionClaim(claimId) }), { wrapper });
    await waitFor(() => expect(result.current.claim.data).toBeDefined());
    const version = result.current.claim.data!.version;
    const seen: string[] = [];
    const off = client.getQueryCache().subscribe(() => {
      const s = client.getQueryData<ClaimDetail>(claimsKeys.detail(claimId))?.status;
      if (s && s !== seen.at(-1)) seen.push(s);
    });
    let err: unknown;
    await act(async () => {
      err = await result.current.move.mutateAsync({ body: { to: "lodged" }, version }).catch((e: unknown) => e);
    });
    off();
    expect(err).toBeInstanceOf(ApiError);
    expect(seen).toContain("lodged");
    expect(client.getQueryData<ClaimDetail>(claimsKeys.detail(claimId))?.status).toBe("draft");
  });

  it("an edit with a stale version is a 412 and the cache returns to the server's value", async () => {
    const { wrapper, client } = setup();
    const claimId = id("CLM-2026-0031");
    const { result } = renderHook(() => ({ claim: useClaim(claimId), update: useUpdateClaim(claimId) }), { wrapper });
    await waitFor(() => expect(result.current.claim.data).toBeDefined());
    const original = result.current.claim.data!.title;
    let err: unknown;
    await act(async () => {
      err = await result.current.update.mutateAsync({ patch: { title: "Changed" }, version: 999 }).catch((e: unknown) => e);
    });
    expect((err as ApiError).kind).toBe("precondition_failed");
    expect(client.getQueryData<ClaimDetail>(claimsKeys.detail(claimId))?.title).toBe(original);
    await act(async () => {
      await result.current.update.mutateAsync({ patch: { title: "Moisture above spec in 40 drums (lot 26-0918)" }, version: result.current.claim.data!.version });
    });
    expect(client.getQueryData<ClaimDetail>(claimsKeys.detail(claimId))?.title).toContain("lot 26-0918");
  });

  it("removing a draft's evidence is optimistic", async () => {
    const { wrapper, client } = setup();
    const claimId = id("CLM-2026-0034");
    const { result } = renderHook(() => ({ claim: useClaim(claimId), remove: useRemoveEvidence(claimId) }), { wrapper });
    await waitFor(() => expect(result.current.claim.data?.evidence).toHaveLength(1));
    await act(async () => {
      await result.current.remove.mutateAsync(result.current.claim.data!.evidence[0].id);
    });
    expect(client.getQueryData<ClaimDetail>(claimsKeys.detail(claimId))?.evidence).toHaveLength(0);
  });

  it("live events refresh the register, the record, its policy and shipment", () => {
    const keys = claimEventKeys({ type: "claim.status_changed", subject_id: "c1", payload: { policy_id: "pol", shipment_id: "s1" } });
    expect(keys).toEqual([["claims", "list"], ["claims", "board"], ["claims", "detail", "c1"], ["insurance-policies", "detail", "pol"], ["shipments", "detail", "s1"]]);
    expect(keysForEvent({ id: "1", type: "claim.created", subject_type: "claim", subject_id: "c9", payload: {} })).toContainEqual(["claims", "detail", "c9"]);
  });
});

describe("claims http adapter", () => {
  beforeEach(() => setApiMode("http"));
  afterEach(() => vi.unstubAllGlobals());

  it("planned paths, If-Match on writes, multipart evidence", async () => {
    const calls: { url: URL; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: new URL(url), init });
      return new Response(JSON.stringify({ groups: [], total: 0, items: [], next_cursor: null }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    await claimsApi.board("status", { open: true });
    expect(calls[0].url.search).toBe("?open=true&group_by=status");
    await claimsApi.transition("c1", { to: "rejected", reason: "Outside the time bar" }, { ifMatch: etagFor(5) });
    expect(calls[1].url.pathname).toBe("/api/v1/claims/c1/transitions");
    expect((calls[1].init.headers as Record<string, string>)["If-Match"]).toBe('W/"5"');
    await claimsApi.settle("c1", { method: "credit_note", amount: { amount: "10", currency: "USD" }, settled_on: "2026-12-01" }, { ifMatch: etagFor(6) });
    expect(calls[2].init.method).toBe("PUT");
    expect(calls[2].url.pathname).toBe("/api/v1/claims/c1/settlement");
    await claimsApi.addEvidence("c1", { kind: "photo", file: new File(["x"], "a.jpg", { type: "image/jpeg" }) });
    expect(calls[3].init.body).toBeInstanceOf(FormData);
    expect((calls[3].init.body as FormData).get("kind")).toBe("photo");
    await claimsApi.removeEvidence("c1", "e1");
    expect(calls[4].init.method).toBe("DELETE");
    expect(calls[5].url.pathname).toBe("/api/v1/claims/c1");
  });
});
