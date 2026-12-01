import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/core";
import { resetOrdersMock } from "@/lib/api/orders";
import { matchesParty, partiesApi, partiesKeys, patchList, resetPartiesMock, useMoveParty, type PartiesList } from "../index";
import { channelChangeRefusal, typeChangeRefusal } from "../rules";

const party = async (id: string) => partiesApi.get(id);

describe("party board guards", () => {
  beforeEach(() => resetPartiesMock());

  it("forwarders and CHAs swap freely; trading parties only without open work", async () => {
    expect(typeChangeRefusal(await party("bluewave-logistics"), "cha")).toBeNull();
    expect(typeChangeRefusal(await party("rhein-chemie"), "supplier")).toBe("Rhein Chemie Handels GmbH has 3 open orders and shipments as a customer. Close them before reclassifying.");
    expect(typeChangeRefusal({ name: "Kutch Salt", type: "supplier", open_count: 0 }, "customer")).toBeNull();
  });

  it("never mixes trade and service roles, and leaves banks and carriers to Integrations", async () => {
    expect(typeChangeRefusal(await party("nordtex"), "forwarder")).toBe("A customer can't become a forwarder. If Nordtex GmbH also works as one, add it again as a forwarder.");
    expect(typeChangeRefusal(await party("maersk"), "customer")).toBe("Maersk is a carrier identified by its SCAC code, so it can't be reclassified.");
    expect(typeChangeRefusal(await party("coastal-bank"), "supplier")).toMatch(/AD code/);
    expect(typeChangeRefusal(await party("shah-customs"), "bank")).toBe("A bank is added from Integrations, where its AD code is checked.");
  });

  it("the preferred channel must be one you have a contact on", async () => {
    const rhein = await party("rhein-chemie");
    expect(rhein.reachable_channels).toEqual(["email", "whatsapp"]);
    expect(channelChangeRefusal(rhein, "whatsapp")).toBeNull();
    expect(channelChangeRefusal(await party("rajkot-forge"), "email")).toBe("No email contact for Rajkot Forge Works. Add one under Contacts first.");
    expect(channelChangeRefusal(rhein, "portal")).toMatch(/no portal connected/);
  });
});

describe("parties mock: PATCH type / preferred_channel", () => {
  beforeEach(() => resetPartiesMock());

  it("reclassifies and recounts", async () => {
    const next = await partiesApi.update("bluewave-logistics", { type: "cha" });
    expect(next.type).toBe("cha");
    const list = await partiesApi.list({});
    expect(list.counts).toMatchObject({ forwarder: 0, cha: 2 });
  });

  it("refuses with the board's reason", async () => {
    const err = await partiesApi.update("maersk", { type: "customer" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.message).toMatch(/SCAC code/);
    const bad = await partiesApi.update("rajkot-forge", { preferred_channel: "email" }).catch((e) => e);
    expect(bad.status).toBe(422);
    expect((await party("rajkot-forge")).preferred_channel).toBe("phone");
  });

  it("changes the preferred channel", async () => {
    expect((await partiesApi.update("rhein-chemie", { preferred_channel: "whatsapp" })).preferred_channel).toBe("whatsapp");
  });
});

describe("search", () => {
  beforeEach(() => resetPartiesMock());

  it("matches name, registration ID and city, ignoring case", async () => {
    const all = (await partiesApi.list({})).items;
    const hits = (q: string) => all.filter((p) => matchesParty(p, q)).map((p) => p.id);
    expect(hits("bluewave")).toEqual(["bluewave-logistics"]);
    expect(hits("24aaccg4421k1z8")).toEqual(["gujarat-solvents"]);
    expect(hits("hamburg")).toEqual(["rhein-chemie", "nordtex", "hapag-lloyd"]);
    expect(hits("")).toHaveLength(all.length);
    expect((await partiesApi.list({ q: "rotterdam" })).items.map((p) => p.id)).toEqual(["veldhuis-pharma"]);
  });
});

describe("schedule", () => {
  beforeEach(() => {
    resetPartiesMock();
    resetOrdersMock();
  });

  it("has order windows from Orders, shipment windows, and what is due", async () => {
    const s = await partiesApi.schedule();
    const rhein = s.find((x) => x.party_id === "rhein-chemie")!;
    expect(rhein.windows.map((w) => w.ref)).toEqual(["PO 4500-8812", "EXP-0418", "EXP-0393"]);
    expect(rhein.events.map((e) => e.kind)).toEqual(expect.arrayContaining(["sailing", "arrival", "payment_due", "fact_review"]));
    const scheldt = s.find((x) => x.party_id === "scheldt-chemicals")!;
    expect(scheldt.events.find((e) => e.ref === "PI/26-27/088")).toMatchObject({ kind: "payment_due", title: "Advance due" });
  });

  it("a confirmed fact is no longer due", async () => {
    const before = (await partiesApi.schedule()).find((x) => x.party_id === "nordtex")!;
    expect(before.events.filter((e) => e.kind === "fact_review")).toHaveLength(1);
    await partiesApi.confirmMemory("mem-nordtex-1");
    const after = (await partiesApi.schedule()).find((x) => x.party_id === "nordtex")!;
    expect(after.events.filter((e) => e.kind === "fact_review")).toHaveLength(0);
  });
});

describe("useMoveParty", () => {
  beforeEach(() => resetPartiesMock());
  afterEach(() => vi.restoreAllMocks());

  async function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
    qc.setQueryData(partiesKeys.list({}), await partiesApi.list({}));
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const hook = renderHook(() => useMoveParty(), { wrapper });
    const list = () => qc.getQueryData<PartiesList>(partiesKeys.list({}));
    return { hook, list };
  }

  it("reclassifies at once and keeps it when the server agrees", async () => {
    const { hook, list } = await setup();
    let done!: Promise<unknown>;
    act(() => {
      done = hook.result.current.mutateAsync({ id: "bluewave-logistics", patch: { type: "cha" } });
    });
    await waitFor(() => expect(list()?.counts.cha).toBe(2));
    expect(list()?.items.find((p) => p.id === "bluewave-logistics")?.type).toBe("cha");
    await done;
    await waitFor(() => expect(list()?.counts).toMatchObject({ forwarder: 0, cha: 2 }));
  });

  it("rolls back when the server refuses", async () => {
    let refuse!: () => void;
    vi.spyOn(partiesApi, "update").mockImplementation(() => new Promise((_, reject) => (refuse = () => reject(new ApiError({ title: "Conflict", status: 409, detail: "Nope" })))));
    const { hook, list } = await setup();
    let done!: Promise<unknown>;
    act(() => {
      done = hook.result.current.mutateAsync({ id: "rhein-chemie", patch: { preferred_channel: "whatsapp" } });
    });
    await waitFor(() => expect(list()?.items.find((p) => p.id === "rhein-chemie")?.preferred_channel).toBe("whatsapp"));
    refuse();
    await expect(done).rejects.toThrow("Nope");
    await waitFor(() => expect(list()?.items.find((p) => p.id === "rhein-chemie")?.preferred_channel).toBe("email"));
  });

  it("drops a reclassified row from a page filtered to its old type", async () => {
    const page = await partiesApi.list({ type: "forwarder" });
    expect(patchList(page, "bluewave-logistics", { type: "cha" }, "forwarder").items).toHaveLength(0);
  });
});
