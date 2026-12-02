import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { bookingsApi } from "@/lib/api/bookings";
import { containersApi } from "@/lib/api/containers";
import { vgmApi } from "@/lib/api/vgm";
import { packingListsApi } from "@/lib/api/packing-lists";
import { transportDocumentsApi } from "@/lib/api/transport-documents";
import { shippingInstructionsApi } from "@/lib/api/shipping-instructions";
import { dgApi } from "@/lib/api/dg";

interface Call {
  url: URL;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function stub(status = 200, body: unknown = {}, etag: string | null = 'W/"8"') {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: new URL(url), method: init.method ?? "GET", headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined });
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (etag) headers.ETag = etag;
      return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
    }),
  );
  return calls;
}

const S = "5a1e0000-0000-4000-a000-000000000418";
const ID = "b00c0000-0000-4000-a000-000000004181";

beforeEach(() => setApiMode("http"));
afterEach(() => {
  setApiMode(null);
  vi.unstubAllGlobals();
});

const last = (calls: Call[]) => calls[calls.length - 1];
const path = (c: Call) => `${c.method} ${c.url.pathname}`;

describe("shipment-ops http adapters call the contract's paths", () => {
  it("bookings: paths, If-Match, defaults filled, ETag returned", async () => {
    const calls = stub(200, [], 'W/"8"');
    await bookingsApi.list(S);
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/bookings`);
    const r = await bookingsApi.create(S, { carrier_id: null }, { ifMatch: 'W/"7"', idempotencyKey: "k1" });
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/bookings`);
    expect(last(calls).headers["If-Match"]).toBe('W/"7"');
    expect(last(calls).headers["Idempotency-Key"]).toBe("k1");
    expect(last(calls).body).toEqual({ status: "requested", carrier_id: null });
    expect(r.etag).toBe('W/"8"');
    await bookingsApi.update(S, ID, { voyage_no: "1" });
    expect(path(last(calls))).toBe(`PATCH /api/v1/shipments/${S}/bookings/${ID}`);
    await bookingsApi.confirm(S, ID, { booking_number: "X" });
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/bookings/${ID}/confirm`);
    await bookingsApi.cancel(S, ID, { reason: "r" });
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/bookings/${ID}/cancel`);
    await bookingsApi.setCutoff(S, ID, "vgm", { at: null });
    expect(path(last(calls))).toBe(`PUT /api/v1/shipments/${S}/bookings/${ID}/cutoffs/vgm`);
    await bookingsApi.rollOver(S, ID, { vessel_name: "V", voyage_no: "1", etd: "2026-12-10T00:00:00Z", reason: "r" });
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/bookings/${ID}/rollover`);
    expect(last(calls).body).toMatchObject({ shift_cutoffs: true });
  });

  it("containers and contents", async () => {
    const calls = stub();
    await containersApi.list(S);
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/containers`);
    await containersApi.create(S, { size_type: "22G1" });
    expect(last(calls).body).toEqual({ is_reefer: false, size_type: "22G1" });
    await containersApi.update(S, "c1", { seal_numbers: ["S"] });
    expect(path(last(calls))).toBe(`PATCH /api/v1/shipments/${S}/containers/c1`);
    stub(204, null);
    const archived = await containersApi.archive(S, "c1", { ifMatch: 'W/"3"' });
    expect(archived).toEqual({ data: null, etag: 'W/"8"' });
    const c2 = stub();
    await containersApi.addContent(S, "c1", { shipment_line_id: "l1", packages_count: 1 });
    expect(path(last(c2))).toBe(`POST /api/v1/shipments/${S}/containers/c1/contents`);
    await containersApi.updateContent(S, "c1", "x1", { packages_count: 2 });
    expect(path(last(c2))).toBe(`PATCH /api/v1/shipments/${S}/containers/c1/contents/x1`);
    stub(204, null);
    await containersApi.removeContent(S, "c1", "x1");
  });

  it("VGM, packing list and transport documents", async () => {
    const calls = stub();
    await vgmApi.declare(S, "c1", { method: "method_1", verified_gross_mass: "1", signatory: { name: "Ab" } });
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/containers/c1/vgm`);
    expect(last(calls).body).toMatchObject({ mass_unit: "KGM" });
    await packingListsApi.get(S);
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/packing-list`);
    await packingListsApi.save(S, { packages: [] });
    expect(path(last(calls))).toBe(`PUT /api/v1/shipments/${S}/packing-list`);
    await packingListsApi.finalize(S);
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/packing-list/finalize`);
    await transportDocumentsApi.create(S, {});
    expect(last(calls).body).toEqual({ document_type_code: "BL" });
    for (const [fn, suffix] of [
      [() => transportDocumentsApi.approveDraft(S, "t1"), "approve-draft"],
      [() => transportDocumentsApi.issue(S, "t1", { issue_date: "2026-12-02" }), "issue"],
      [() => transportDocumentsApi.release(S, "t1", { method: "telex_release" }), "release"],
    ] as const) {
      await fn();
      expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/transport-documents/t1/${suffix}`);
    }
    await transportDocumentsApi.get(S, "t1");
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/transport-documents/t1`);
  });

  it("SI and DG: compose drafts, the send, and the MOCK draft routes", async () => {
    const calls = stub();
    await shippingInstructionsApi.get(S);
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/shipping-instructions`);
    await shippingInstructionsApi.save(S, { notify: "x" }, { ifMatch: 'W/"2"' });
    expect(path(last(calls))).toBe(`PUT /api/v1/shipments/${S}/shipping-instructions`);
    expect(last(calls).headers["If-Match"]).toBe('W/"2"');
    await shippingInstructionsApi.draft(S, { aiAssist: true });
    expect(path(last(calls))).toBe("POST /api/v1/documents/generate");
    expect(last(calls).body).toEqual({ type: "SI", shipment_id: S, ai_assist: true });
    await shippingInstructionsApi.send(S, {});
    expect(path(last(calls))).toBe(`POST /api/v1/shipments/${S}/send-shipping-instructions`);
    expect(last(calls).body).toEqual({ channel: "email", confirm_first_contact: false });
    await dgApi.get(S);
    expect(path(last(calls))).toBe(`GET /api/v1/shipments/${S}/dg-declaration`);
    await dgApi.finalize(S);
    expect(calls.map(path).slice(-2)).toEqual(["POST /api/v1/documents/generate", `GET /api/v1/shipments/${S}/dg-declaration`]);
    await dgApi.productDg("p1");
    expect(path(last(calls))).toBe("GET /api/v1/products/p1/dangerous-goods");
  });

  it("problems come back as ApiError kinds", async () => {
    stub(409, { title: "Conflict", status: 409, detail: "over", details: { code: "over_allocated" } });
    await expect(containersApi.addContent(S, "c1", { shipment_line_id: "l1", packages_count: 1 })).rejects.toMatchObject({ kind: "conflict", code: "over_allocated" });
    stub(412, { title: "Changed", status: 412, details: { current_version: 9 } });
    await expect(bookingsApi.update(S, ID, {}, { ifMatch: 'W/"1"' })).rejects.toMatchObject({ kind: "precondition_failed", serverVersion: 9 });
  });
});
