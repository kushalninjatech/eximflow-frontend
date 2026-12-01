import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, apiUrl, etagFor, etagOf, fillPath, send, versionOf } from "@/lib/api/core";
import { onUnauthenticated, setTokenSource } from "@/lib/auth/token";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";

type Call = { url: string; init: RequestInit };

function mockFetch(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const text = body === undefined ? "" : JSON.stringify(body);
    return new Response(status === 204 ? null : text, {
      status,
      headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json", ...headers },
    });
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const header = (c: Call, name: string) => new Headers(c.init.headers).get(name);

describe("request layer", () => {
  let release: () => void;
  beforeEach(() => {
    release = setTokenSource(async () => "fake:org_demo_meridian:demo_owner");
  });
  afterEach(() => {
    release();
    vi.unstubAllGlobals();
    resetLocaleContext();
  });

  it("sends the bearer token, Accept-Language and builds the URL from the base", async () => {
    setLocaleContext({ uiLocale: "en-XA" });
    const calls = mockFetch(200, { items: [], next_cursor: null });
    await api.get("/parties", { query: { q: "noor", limit: 2, role: undefined } });
    expect(calls[0].url).toBe("http://localhost:3000/api/v1/parties?q=noor&limit=2");
    expect(header(calls[0], "Authorization")).toBe("Bearer fake:org_demo_meridian:demo_owner");
    expect(header(calls[0], "Accept-Language")).toBe("en-XA");
    expect(header(calls[0], "Idempotency-Key")).toBeNull();
  });

  it("repeats array query values", () => {
    expect(apiUrl("/shipments", { phase: ["planning", "in_transit"], q: "" })).toBe("http://localhost:3000/api/v1/shipments?phase=planning&phase=in_transit");
  });

  it("fills and encodes path parameters", () => {
    expect(fillPath("/parties/{party_id}/contacts/{contact_id}", { party_id: "a b", contact_id: "c/d" })).toBe("/parties/a%20b/contacts/c%2Fd");
    expect(() => fillPath("/parties/{party_id}", {})).toThrow(/party_id/);
  });

  it("adds an Idempotency-Key to POSTs, reusing the caller's key", async () => {
    const calls = mockFetch(201, { id: "p1" });
    await api.post("/parties", { body: { legal_name: "Acme", roles: ["customer"], country: "DE" }, idempotencyKey: "key-1" });
    await api.post("/parties", { body: { legal_name: "Acme", roles: ["customer"], country: "DE" } });
    expect(header(calls[0], "Idempotency-Key")).toBe("key-1");
    expect(header(calls[1], "Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/);
    expect(header(calls[0], "Content-Type")).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ legal_name: "Acme" });
  });

  it("sends If-Match and returns the ETag", async () => {
    const calls = mockFetch(200, { id: "p1", version: 3 }, { ETag: 'W/"3"' });
    const res = await send<{ version: number }>("/parties/p1", { method: "PATCH", body: { notes: "x" }, ifMatch: etagFor(2) });
    expect(header(calls[0], "If-Match")).toBe('W/"2"');
    expect(res.etag).toBe('W/"3"');
    expect(versionOf(res.etag)).toBe(3);
    expect(etagOf({ version: 7 })).toBe('W/"7"');
  });

  it("returns undefined for 204", async () => {
    mockFetch(204);
    await expect(api.delete("/parties/{party_id}", { path: { party_id: "p1" }, ifMatch: 'W/"1"' })).resolves.toBeUndefined();
  });

  it("maps 412 to a precondition_failed error with the catalogue-first message", async () => {
    mockFetch(412, { type: "https://eximflow.online/problems/precondition-failed", title: "The record changed since you loaded it", status: 412, detail: "Someone changed this record after you loaded it. Reload and try again.", details: { current_version: 4 } });
    const err = await send("/parties/p1", { method: "PATCH", body: {}, ifMatch: 'W/"1"' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.kind).toBe("precondition_failed");
    expect(err.status).toBe(412);
  });

  it("maps 409 has_dependents with the dependents list", async () => {
    mockFetch(409, {
      title: "Conflict",
      status: 409,
      detail: "This is still used by open work. Finish or cancel it first.",
      details: { code: "has_dependents", dependents: [{ subject_type: "shipment", label: "Shipment", count: 6, refs: ["EXP-0386"] }] },
    });
    const err = (await send("/parties/p1", { method: "DELETE", ifMatch: 'W/"1"' }).catch((e) => e)) as ApiError;
    expect(err.kind).toBe("has_dependents");
    expect(err.code).toBe("has_dependents");
    expect(err.dependents[0]).toMatchObject({ label: "Shipment", count: 6 });
    expect(err.message).toBe("This is still used by open work. Finish or cancel it first.");
  });

  it("maps 422 issues to field paths", async () => {
    mockFetch(422, {
      title: "Some fields need attention",
      status: 422,
      errors: [
        { loc: ["body", "legal_name"], msg: "Field required", type: "missing" },
        { loc: ["body", "contacts", 0, "email"], msg: "Not an email", type: "value_error" },
        { loc: ["body", "legal_name"], msg: "Second message", type: "x" },
        { loc: ["query", "group_by"], msg: "Bad grouping", type: "enum" },
      ],
    });
    const err = (await send("/parties", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(err.kind).toBe("validation");
    expect(err.fieldErrors).toEqual({ legal_name: "Field required", "contacts.0.email": "Not an email", group_by: "Bad grouping" });
  });

  it.each([
    [403, { code: "costs_hidden" }, "costs_hidden"],
    [403, undefined, "forbidden"],
    [409, { code: "subject_archived" }, "archived"],
    [409, { code: "ai_feature_disabled" }, "ai_disabled"],
    [404, undefined, "not_found"],
    [428, undefined, "precondition_required"],
    [429, undefined, "rate_limited"],
    [503, undefined, "unavailable"],
    [500, undefined, "server"],
  ])("maps %i %o to %s", async (status, details, kind) => {
    mockFetch(status, { title: "x", status, detail: "Server says", details });
    const err = (await send("/x").catch((e) => e)) as ApiError;
    expect(err.kind).toBe(kind);
  });

  it("reports 401 to the session", async () => {
    mockFetch(401, { title: "Sign in required", status: 401, detail: "Sign in to continue." });
    const seen = vi.fn();
    const off = onUnauthenticated(seen);
    const err = (await send("/me").catch((e) => e)) as ApiError;
    off();
    expect(err.kind).toBe("unauthenticated");
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }));
  });

  it("turns a failed fetch into a network error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const err = (await send("/me").catch((e) => e)) as ApiError;
    expect(err.kind).toBe("network");
    expect(err.status).toBe(0);
  });

  it("uploads multipart without a JSON content type", async () => {
    const calls = mockFetch(201, { document_id: "d1" });
    const form = new FormData();
    form.set("subject_type", "party");
    await api.post("/files", { form });
    expect(calls[0].init.body).toBe(form);
    expect(header(calls[0], "Content-Type")).toBeNull();
  });
});
