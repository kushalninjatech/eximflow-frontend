import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError, setApiMode } from "@/lib/api/core";
import {
  partiesKeys,
  partyEventKeys,
  resetPartiesMock,
  useArchiveParty,
  useBankAccounts,
  useDecideFact,
  useDocumentRequirements,
  useParties,
  useParty,
  usePartyFacts,
  useUpdateBankAccount,
  useUpdateParty,
} from "../index";
import { PARTY_IDS } from "../mock/fixtures";
import { keysForEvent, subscribeMockStream, type StreamEvent } from "@/lib/api/stream";
import { mockPartiesApi } from "../mock/adapter";
import { iban } from "../mock/ids";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetPartiesMock();
  setApiMode("mock");
});
afterEach(() => setApiMode(null));

describe("parties hooks", () => {
  it("useParties pages through the list with loadMore", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useParties({}, { limit: 4 }), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    expect(result.current.hasMore).toBe(true);
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(8));
  });

  it("useUpdateParty applies at once and rolls back on a stale version (412)", async () => {
    const { wrapper, client } = setup();
    const id = PARTY_IDS["osaka"];
    const { result } = renderHook(() => ({ party: useParty(id), update: useUpdateParty(id) }), { wrapper });
    await waitFor(() => expect(result.current.party.data).toBeDefined());
    const version = result.current.party.data!.version;

    await act(async () => {
      await result.current.update.mutateAsync({ patch: { display_name: "Naniwa" }, version });
    });
    expect(client.getQueryData<{ display_name: string; version: number }>(partiesKeys.detail(id))).toMatchObject({ display_name: "Naniwa", version: version + 1 });

    let error: unknown;
    await act(async () => {
      await result.current.update.mutateAsync({ patch: { display_name: "Stale edit" }, version }).catch((e) => (error = e));
    });
    expect((error as ApiError).kind).toBe("precondition_failed");
    expect(client.getQueryData<{ display_name: string }>(partiesKeys.detail(id))?.display_name).toBe("Naniwa");
  });

  it("useArchiveParty removes the row optimistically and puts it back on has_dependents", async () => {
    const { wrapper } = setup();
    const id = PARTY_IDS["rhein-chemie"];
    const { result } = renderHook(() => ({ list: useParties({}, { limit: 200 }), archive: useArchiveParty() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(10));
    const version = result.current.list.items.find((p) => p.id === id)!.version;
    let error: unknown;
    await act(async () => {
      await result.current.archive.mutateAsync({ partyId: id, version }).catch((e) => (error = e));
    });
    expect((error as ApiError).kind).toBe("has_dependents");
    await waitFor(() => expect(result.current.list.items.some((p) => p.id === id)).toBe(true));
  });

  it("useDecideFact confirms optimistically and the learned rule appears", async () => {
    const { wrapper } = setup();
    const id = PARTY_IDS["rhein-chemie"];
    const { result } = renderHook(() => ({ facts: usePartyFacts(id), rules: useDocumentRequirements(id), decide: useDecideFact(id) }), { wrapper });
    await waitFor(() => expect(result.current.facts.data && result.current.rules.data).toBeTruthy());
    const fact = result.current.facts.data!.find((f) => f.text.startsWith("Their customs broker"))!;
    act(() => result.current.decide.mutate({ factId: fact.id, decision: "confirm" }));
    await waitFor(() => expect(result.current.facts.data!.find((f) => f.id === fact.id)?.status).toBe("confirmed"));
    await waitFor(() => expect(result.current.rules.data!.some((r) => r.document_type_code === "BL_DRAFT")).toBe(true));
  });

  it("useUpdateBankAccount shows a detail change as unverified straight away", async () => {
    const { wrapper } = setup();
    const id = PARTY_IDS["elbe-forwarding"];
    const { result } = renderHook(() => ({ accounts: useBankAccounts(id), update: useUpdateBankAccount(id) }), { wrapper });
    await waitFor(() => expect(result.current.accounts.data).toBeDefined());
    const acct = result.current.accounts.data!.find((a) => a.verification_status === "verified")!;
    act(() => result.current.update.mutate({ account: acct, patch: { iban: iban("DE", "200905000111111100") } }));
    await waitFor(() => expect(result.current.accounts.data!.find((a) => a.id === acct.id)).toMatchObject({ verification_status: "unverified", payable: false }));
    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
  });
});

describe("live update keys", () => {
  it("maps domain events to the caches they refresh", () => {
    expect(partyEventKeys({ type: "party.updated", subject_type: "party", subject_id: "p1" })).toEqual([["parties", "list"], ["parties", "board"], ["parties", "detail", "p1"]]);
    expect(partyEventKeys({ type: "party_bank_account.updated", subject_type: "party_bank_account", subject_id: "b1", payload: { party_id: "p1" } })).toEqual([
      ["parties", "detail", "p1", "bank-accounts"],
      ["parties", "detail", "p1", "summary"],
    ]);
    expect(partyEventKeys({ type: "invoice.issued", payload: { party_id: "p1" } })).toEqual([["parties", "detail", "p1", "summary"], ["parties", "detail", "p1", "exposure"]]);
    expect(partyEventKeys({ type: "shipment.updated" })).toEqual([]);
  });

  it("is registered with the stream registry, and mock writes emit the events the backend would", async () => {
    const keys = keysForEvent({ id: "1", type: "party_bank_account.verified", subject_type: "party_bank_account", subject_id: "b1", payload: { party_id: "p1" } });
    expect(keys).toContainEqual(["parties", "detail", "p1", "bank-accounts"]);
    const seen: StreamEvent[] = [];
    const stop = subscribeMockStream((e) => seen.push(e));
    const id = PARTY_IDS["hanoi"];
    await mockPartiesApi.addContact(id, { name: "Trần Văn Minh", email: "minh@hanoigarments.example" });
    const [acct] = await mockPartiesApi.listBankAccounts(PARTY_IDS["gujarat-dyes"]);
    stop();
    expect(seen.map((e) => e.type)).toEqual(["party.updated"]);
    expect(seen[0]).toMatchObject({ subject_type: "party", subject_id: id, payload: { fields: ["contacts"] } });
    expect(acct).toBeDefined();
  });
});
