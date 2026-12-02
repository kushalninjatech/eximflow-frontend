import { describe, expect, it } from "vitest";
import { bookingGuards, bookingHistory, bookingPatch, confirmDefaults, currentBooking, cutoffsAfterEtd, cutoffsOf, imoCheck, nextCutoff, nextStatuses, rolloverPreview, transitDays, validateBookingForm, validateRollover, vesselVoyage, withImoCheckDigit } from "../logic";
import type { Booking } from "../types";

const NOW = Date.parse("2026-12-02T10:00:00Z");
const H = 3_600_000;
const iso = (ms: number) => new Date(NOW + ms).toISOString();

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: "b1",
  shipment_id: "s1",
  status: "confirmed",
  is_current: true,
  booking_number: "62184097",
  booking_request_ref: null,
  carrier_id: "c",
  forwarder_id: null,
  vessel_name: "Northern Star",
  vessel_imo: "9074729",
  voyage_no: "0471W",
  service_code: null,
  service_contract_ref: null,
  etd: iso(48 * H),
  eta: iso(28 * 24 * H),
  si_cutoff: iso(18 * H),
  vgm_cutoff: iso(26 * H),
  dg_cutoff: iso(5 * H),
  cy_cutoff: iso(40 * H),
  doc_cutoff: iso(-2 * H),
  empty_pickup_depot: null,
  free_days_origin: 7,
  free_days_destination: 14,
  confirmed_at: iso(-72 * H),
  cancelled_at: null,
  cancel_reason: null,
  created_at: iso(-96 * H),
  rollovers: [],
  ...over,
});

describe("cut-offs (SHP-07)", () => {
  it("orders by time with tone and missed state", () => {
    const v = cutoffsOf(booking(), { siSent: true }, NOW);
    expect(v.map((c) => c.kind)).toEqual(["doc", "dg", "si", "vgm", "cy"]);
    expect(v[0]).toMatchObject({ kind: "doc", missed: true, tone: "block" });
    expect(v[1]).toMatchObject({ kind: "dg", tone: "block" });
    expect(v[2]).toMatchObject({ kind: "si", done: true, tone: "ok" });
    expect(v[3]).toMatchObject({ kind: "vgm", tone: "warn" });
    expect(nextCutoff(v)?.kind).toBe("doc");
    expect(nextCutoff(cutoffsOf(booking({ doc_cutoff: null }), {}, NOW))?.kind).toBe("dg");
  });

  it("unset cut-offs sort last and cut-offs after ETD are reported", () => {
    const v = cutoffsOf(booking({ dg_cutoff: null }), {}, NOW);
    expect(v[v.length - 1]).toMatchObject({ kind: "dg", at: null, tone: "neutral" });
    expect(cutoffsAfterEtd(booking({ cy_cutoff: iso(60 * H) }))).toEqual(["cy"]);
  });
});

describe("roll-over (SHP-08)", () => {
  it("shifts cut-offs and ETA with the ETD unless given", () => {
    const p = rolloverPreview(booking(), { vessel_name: "Clorinda", voyage_no: "0450W", etd: iso(48 * H + 72 * H), reason: "Omitted call", si_cutoff: iso(90 * H) });
    expect(p.deltaMs).toBe(72 * H);
    expect(p.after.vgm).toBe(iso(26 * H + 72 * H));
    expect(p.after.si).toBe(iso(90 * H));
    expect(p.eta).toBe(iso(28 * 24 * H + 72 * H));
    expect(p.unchanged).toBe(false);
  });

  it("keeps cut-offs when shift_cutoffs is off", () => {
    const p = rolloverPreview(booking(), { vessel_name: "X", voyage_no: "1", etd: iso(100 * H), reason: "r", shift_cutoffs: false });
    expect(p.after.vgm).toBe(iso(26 * H));
  });

  it("guards: not current, dead, sailed, unchanged", () => {
    const same = { vessel_name: "Northern Star", voyage_no: "0471W", etd: iso(48 * H), reason: "r" };
    expect(validateRollover(booking(), same, "booked")).toEqual(["rollover_unchanged"]);
    expect(validateRollover(booking({ is_current: false }), { ...same, voyage_no: "2" }, "booked")).toContain("booking_not_current");
    expect(validateRollover(booking({ status: "completed" }), { ...same, voyage_no: "2" }, "booked")).toContain("booking_dead");
    expect(validateRollover(booking(), { ...same, voyage_no: "2" }, "sailed")).toContain("already_sailed");
    expect(validateRollover(booking(), {}, "booked")).toEqual(expect.arrayContaining(["reason_required", "vessel_required", "voyage_required", "etd_required"]));
  });
});

describe("booking guards and form (SHP-06)", () => {
  it("guards per status", () => {
    expect(bookingGuards(booking({ status: "requested" }), "planning")).toMatchObject({ canConfirm: true, canCancel: true, canRollOver: true, statuses: ["received", "rejected", "cancelled"] });
    expect(bookingGuards(booking({ status: "cancelled", is_current: false }), "planning")).toMatchObject({ canConfirm: false, canCancel: false, canEditCutoffs: false, rollOverBlocked: "booking_not_current" });
    expect(nextStatuses("completed")).toEqual([]);
  });

  it("validates the form", () => {
    expect(validateBookingForm({ vessel_imo: "123", free_days_origin: 400, etd: iso(10 * H), eta: iso(H) }, { requireParty: true, requireNumber: true })).toEqual({
      vessel_imo: "imo_format",
      free_days_origin: "free_days_range",
      eta: "eta_before_etd",
      _: "carrier_or_forwarder",
      booking_number: "required",
    });
  });

  it("IMO check digit", () => {
    expect(imoCheck("IMO 9074729")).toEqual({ ok: true, code: null, value: "9074729" });
    expect(imoCheck("9074728").code).toBe("check_digit");
    expect(imoCheck("90747").code).toBe("format");
    expect(imoCheck(withImoCheckDigit("941277")).ok).toBe(true);
  });

  it("current, history, patch, defaults, labels", () => {
    const old = booking({ id: "b0", is_current: false, created_at: iso(-200 * H) });
    expect(currentBooking([old, booking()])?.id).toBe("b1");
    expect(bookingHistory([booking(), old]).map((b) => b.id)).toEqual(["b0"]);
    expect(bookingPatch(booking(), { vessel_name: "Northern Star", voyage_no: "0472W" })).toEqual({ voyage_no: "0472W" });
    expect(confirmDefaults(booking())).toMatchObject({ booking_number: "62184097", vgm_cutoff: iso(26 * H) });
    expect(vesselVoyage(booking())).toBe("Northern Star · 0471W");
    expect(transitDays(booking())).toBe(26);
  });
});
