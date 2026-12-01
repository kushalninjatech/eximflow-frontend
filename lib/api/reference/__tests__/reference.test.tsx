import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { callOp, setApiMode } from "@/lib/api/core";
import { displayName, matchesQuery, minorUnits, rankByCode, useCountries, useMembers, usePartySearch, usePaymentTerms, useRecordSearch } from "@/lib/api/reference";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => setApiMode("mock"));
afterEach(() => setApiMode(null));

describe("reference datasets (mock adapter)", () => {
  it("carry every ISO country and currency", async () => {
    const countries = await callOp("list_countries");
    expect(countries.length).toBeGreaterThanOrEqual(249);
    expect(countries.find((c) => c.iso2 === "DE")).toMatchObject({ iso3: "DEU", default_currency: "EUR", eu_member: true, phone_prefix: "+49" });
    const currencies = await callOp("list_currencies");
    expect(currencies.length).toBeGreaterThan(170);
    expect(currencies.find((c) => c.code === "KWD")?.minor_units).toBe(3);
  });
  it("has Incoterms 2020 with risk and cost transfer", async () => {
    const terms = await callOp("list_incoterms");
    expect(terms.map((t) => t.code)).toEqual(["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"]);
    expect(terms.find((t) => t.code === "FOB")?.transport_scope).toBe("sea_only");
  });
  it("searches ~300 ports by name, code and country", async () => {
    const all = await callOp("list_ports", { query: { limit: 200 } });
    expect(all.items.length).toBe(200);
    expect(all.next_cursor).not.toBeNull();
    const ham = await callOp("list_ports", { query: { q: "hamburg" } });
    expect(ham.items[0].unlocode).toBe("DEHAM");
    const code = await callOp("list_ports", { query: { q: "INNSA" } });
    expect(code.items[0].name).toMatch(/Nhava Sheva/);
    const india = await callOp("list_ports", { query: { country: "IN", limit: 100 } });
    expect(india.items.every((p) => p.country_code === "IN")).toBe(true);
    expect(await callOp("get_port", { path: { unlocode: "sgsin" } })).toMatchObject({ unlocode: "SGSIN" });
  });
  it("looks up HS by digits or words, and units by kind", async () => {
    const byCode = await callOp("search_hs", { query: { q: "0801" } });
    expect(byCode.items[0].code).toBe("0801");
    const byWord = await callOp("search_hs", { query: { q: "coffee", level: "heading" } });
    expect(byWord.items.some((h) => h.code === "0901")).toBe(true);
    const weights = await callOp("list_units", { query: { kind: "weight" } });
    expect(weights.every((u) => u.kind === "weight")).toBe(true);
    const containers = await callOp("list_container_types");
    expect(containers.find((c) => c.code === "45G1")?.length_ft).toBe(40);
    expect((await callOp("list_package_types")).length).toBeGreaterThan(300);
  });
});

describe("picker hooks", () => {
  it("search parties by name, tax id and role", async () => {
    const { result } = renderHook(() => usePartySearch("811 204", {}), { wrapper });
    await waitFor(() => expect(result.current.data?.[0]?.legal_name).toBe("Rheinfeld Chemie GmbH"));
    const { result: banks } = renderHook(() => usePartySearch("", { role: "bank" }), { wrapper });
    await waitFor(() => expect(banks.current.data?.every((p) => p.roles.includes("bank"))).toBe(true));
  });
  it("load countries, members, payment terms and records", async () => {
    const c = renderHook(() => useCountries(), { wrapper });
    const m = renderHook(() => useMembers(), { wrapper });
    const p = renderHook(() => usePaymentTerms(), { wrapper });
    const r = renderHook(() => useRecordSearch("EXP-0418"), { wrapper });
    await waitFor(() => expect(c.result.current.data?.length).toBeGreaterThan(240));
    await waitFor(() => expect(m.result.current.data?.length).toBeGreaterThan(5));
    await waitFor(() => expect(p.result.current.data?.some((t) => t.name === "LC at sight")).toBe(true));
    await waitFor(() => expect(r.result.current.data?.[0]?.subject_id).toBe("shp_0418"));
  });
  it("helpers", () => {
    expect(matchesQuery("são", "Vale Verde São Paulo")).toBe(true);
    expect(matchesQuery("ham de", "Hamburg", "DE")).toBe(true);
    expect(rankByCode([{ c: "XDEHAM" }, { c: "DEHAM" }], "deham", (x) => x.c, (x) => x.c)[0].c).toBe("DEHAM");
    expect(minorUnits("JPY")).toBe(0);
    expect(displayName("region", "DE", "en")).toBe("Germany");
  });
});
