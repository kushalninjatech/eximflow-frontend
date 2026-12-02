import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { callOp } from "@/lib/api/core/ops";
import { etagFor } from "@/lib/api/core/etag";
import { setCurrentDemo } from "@/lib/auth/demo";
import { subscribeMockStream, type StreamEvent } from "@/lib/api/stream";
import { SHIPMENT_IDS, PARTIES } from "@/lib/api/shipment-ops/fixtures";
import { shipmentVersion } from "@/lib/api/shipment-ops/context";
import { resetShipmentOps, shipmentOpsSnapshot } from "@/lib/api/shipment-ops/state";
import { apiError } from "@/lib/api/shipment-ops/__tests__/helpers";
import { bookingsApi } from "../index";

const S = SHIPMENT_IDS;
const H = 3_600_000;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

beforeEach(() => {
  resetShipmentOps();
  setApiMode("mock");
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
});

describe("bookings mock", () => {
  it("lists the current booking first, then history", async () => {
    const list = await bookingsApi.list(S.s0415);
    expect(list.map((b) => [b.status, b.is_current])).toEqual([
      ["confirmed", true],
      ["cancelled", false],
    ]);
    expect(list[0].rollovers).toHaveLength(1);
  });

  it("a new booking becomes current, bumps the shipment version and emits the event", async () => {
    const events: StreamEvent[] = [];
    const off = subscribeMockStream((e) => events.push(e));
    const v = shipmentVersion(S.s0421);
    const r = await bookingsApi.create(S.s0421, { carrier_id: PARTIES.msc.id, etd: at(200 * H), eta: at(900 * H), status: "requested" }, { ifMatch: etagFor(v) });
    off();
    expect(r.etag).toBe(etagFor(v + 1));
    const list = await bookingsApi.list(S.s0421);
    expect(list.filter((b) => b.is_current).map((b) => b.id)).toEqual([r.data.id]);
    expect(events.map((e) => e.type)).toContain("shipment.booking_recorded");
  });

  it("a stale If-Match is a 412 and nothing changes", async () => {
    const err = await apiError(bookingsApi.create(S.s0421, { carrier_id: PARTIES.msc.id }, { ifMatch: etagFor(1) }));
    expect(err.kind).toBe("precondition_failed");
    expect(await bookingsApi.list(S.s0421)).toHaveLength(1);
  });

  it("refuses ETA before ETD and a bad IMO", async () => {
    expect((await apiError(bookingsApi.create(S.s0421, { etd: at(10 * H), eta: at(H) }))).kind).toBe("validation");
    const e = await apiError(bookingsApi.create(S.s0421, { vessel_imo: "12" }));
    expect(e.fieldErrors).toHaveProperty("vessel_imo");
  });

  it("confirm sets the number and makes it current; a cancelled booking can't be confirmed", async () => {
    const [b] = await bookingsApi.list(S.s0421);
    const r = await bookingsApi.confirm(S.s0421, b.id, { booking_number: "MAEU2604117", vessel_name: "Maersk Kinloss", voyage_no: "251W", vgm_cutoff: at(200 * H) });
    expect(r.data).toMatchObject({ status: "confirmed", booking_number: "MAEU2604117", is_current: true });
    expect(r.data.confirmed_at).not.toBeNull();
    const cancelled = (await bookingsApi.list(S.s0415)).find((x) => x.status === "cancelled")!;
    const err = await apiError(bookingsApi.confirm(S.s0415, cancelled.id, { booking_number: "X" }));
    expect(err).toMatchObject({ status: 409, code: "booking_cancelled" });
  });

  it("update needs a carrier or forwarder; a dead status stops being current", async () => {
    const [b] = await bookingsApi.list(S.s0421);
    expect((await apiError(bookingsApi.update(S.s0421, b.id, { carrier_id: null, forwarder_id: null }))).status).toBe(400);
    const r = await bookingsApi.update(S.s0421, b.id, { status: "rejected" });
    expect(r.data).toMatchObject({ status: "rejected", is_current: false });
  });

  it("an unchanged update or cut-off keeps the version", async () => {
    const [b] = await bookingsApi.list(S.s0418);
    const v = shipmentVersion(S.s0418);
    const r = await bookingsApi.setCutoff(S.s0418, b.id, "vgm", { at: b.vgm_cutoff });
    expect(r.etag).toBe(etagFor(v));
    const when = at(30 * H);
    const moved = await bookingsApi.setCutoff(S.s0418, b.id, "vgm", { at: when });
    expect(moved.etag).toBe(etagFor(v + 1));
    expect(moved.data.vgm_cutoff).toBe(when);
  });

  it("cancel twice is a 409", async () => {
    const [b] = await bookingsApi.list(S.s0421);
    await bookingsApi.cancel(S.s0421, b.id, { reason: "Buyer postponed" });
    expect((await apiError(bookingsApi.cancel(S.s0421, b.id, { reason: "again" }))).code).toBe("booking_cancelled");
  });

  it("roll-over shifts the cut-offs with the ETD and keeps history", async () => {
    const [b] = await bookingsApi.list(S.s0418);
    const etd = new Date(new Date(b.etd!).getTime() + 7 * 24 * H).toISOString();
    const r = await bookingsApi.rollOver(S.s0418, b.id, { vessel_name: "Clorinda", voyage_no: "0452W", etd, reason: "Vessel omitted the call" });
    expect(r.data).toMatchObject({ vessel_name: "Clorinda", voyage_no: "0452W", etd });
    expect(new Date(r.data.vgm_cutoff!).getTime() - new Date(b.vgm_cutoff!).getTime()).toBe(7 * 24 * H);
    expect(r.data.rollovers?.at(-1)).toMatchObject({ from_vessel_name: "Northern Star", to_vessel_name: "Clorinda", reason: "Vessel omitted the call" });
  });

  it("roll-over guards: unchanged (422), sailed (409)", async () => {
    const [b] = await bookingsApi.list(S.s0418);
    expect((await apiError(bookingsApi.rollOver(S.s0418, b.id, { vessel_name: b.vessel_name!, voyage_no: b.voyage_no!, etd: b.etd!, reason: "x" }))).code).toBe("rollover_unchanged");
    const [sailed] = await bookingsApi.list(S.s0402);
    expect((await apiError(bookingsApi.rollOver(S.s0402, sailed.id, { vessel_name: "X", voyage_no: "1", etd: at(10 * H), reason: "x" }))).code).toBe("already_sailed");
  });

  it("a viewer can read but not write (403)", async () => {
    setCurrentDemo("demo_viewer");
    expect(await bookingsApi.list(S.s0418)).toHaveLength(1);
    expect((await apiError(bookingsApi.create(S.s0421, {}))).kind).toBe("forbidden");
  });

  it("is served behind the typed operations and in the shipment snapshot", async () => {
    const list = await callOp("list_bookings", { path: { shipment_id: S.s0418 } });
    expect(list[0].booking_number).toBe("62184097");
    const snap = shipmentOpsSnapshot(S.s0418);
    expect(snap.current_booking?.id).toBe(list[0].id);
    expect(snap.cutoffs.map((c) => c.kind)).toEqual(["dg", "si", "doc", "vgm", "cy"]);
    expect(snap.cutoffs.every((c) => !c.done)).toBe(true);
  });

  it("unknown shipment is a 404", async () => {
    expect((await apiError(bookingsApi.list("nope"))).kind).toBe("not_found");
  });
});
