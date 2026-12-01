/**
 * Courier dispatch of original documents (DOC-11): tracking-number check digits per courier, tracking links, and the
 * dispatch's status machine (prepared → sent → delivered | returned).
 */
import type { Courier, CourierDispatch, DispatchStatus } from "../types";

const digits = (s: string) => s.replace(/[\s-]/g, "");

/** IATA air waybill: 3-digit airline prefix + 7-digit serial + check digit = serial mod 7. */
export function iataAwbValid(raw: string): boolean {
  const s = digits(raw);
  if (!/^\d{11}$/.test(s)) return false;
  return Number(s.slice(3, 10)) % 7 === Number(s[10]);
}

/** DHL Express waybill: 10 digits, the last is the first nine mod 7. */
export function dhlValid(raw: string): boolean {
  const s = digits(raw);
  if (!/^\d{10}$/.test(s)) return false;
  return Number(s.slice(0, 9)) % 7 === Number(s[9]);
}

/** FedEx 12-digit tracking number: weights 1, 3, 7 from the right over the first 11 digits; (sum mod 11) mod 10. */
export function fedexCheckDigit(first11: string): number {
  const w = [1, 3, 7];
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += Number(first11[10 - i]) * w[i % 3];
  return (sum % 11) % 10;
}

export function fedexValid(raw: string): boolean {
  const s = digits(raw);
  return /^\d{12}$/.test(s) && fedexCheckDigit(s.slice(0, 11)) === Number(s[11]);
}

/** UPS "1Z" numbers: 16 characters after 1Z; letters map to (code − 63) mod 10; odd positions + 2 × even. */
export function upsCheckDigit(body15: string): number {
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    const c = body15[i];
    const v = /\d/.test(c) ? Number(c) : (c.charCodeAt(0) - 63) % 10;
    sum += i % 2 === 1 ? v * 2 : v;
  }
  return (10 - (sum % 10)) % 10;
}

export function upsValid(raw: string): boolean {
  const s = digits(raw).toUpperCase();
  if (!/^1Z[0-9A-Z]{16}$/.test(s)) return false;
  return upsCheckDigit(s.slice(2, 17)) === Number(s[17]);
}

/** TNT consignment: 9 digits, weights 8 6 4 2 3 5 9 7; check = 11 − sum mod 11 (10 → 0, 11 → 5). */
export function tntCheckDigit(first8: string): number {
  const w = [8, 6, 4, 2, 3, 5, 9, 7];
  const r = 11 - (w.reduce((acc, wi, i) => acc + wi * Number(first8[i]), 0) % 11);
  return r === 10 ? 0 : r === 11 ? 5 : r;
}

export function tntValid(raw: string): boolean {
  const s = digits(raw);
  return /^\d{9}$/.test(s) && tntCheckDigit(s.slice(0, 8)) === Number(s[8]);
}

export type AwbProblem = "required" | "format" | "check_digit";

/** Validate a tracking number for its courier: format first, then the check digit where the courier has one. */
export function validateAwb(courier: Courier, raw: string | null | undefined): AwbProblem | null {
  const s = digits(raw ?? "").toUpperCase();
  if (!s) return "required";
  switch (courier) {
    case "dhl":
      return /^\d{10}$/.test(s) ? (dhlValid(s) ? null : "check_digit") : "format";
    case "fedex":
      return /^\d{12}$/.test(s) ? (fedexValid(s) ? null : "check_digit") : "format";
    case "ups":
      return /^1Z[0-9A-Z]{16}$/.test(s) ? (upsValid(s) ? null : "check_digit") : "format";
    case "tnt":
      return /^\d{9}$/.test(s) ? (tntValid(s) ? null : "check_digit") : "format";
    case "aramex":
      return /^\d{10,12}$/.test(s) ? null : "format";
    case "bluedart":
      return /^\d{11}$/.test(s) ? null : "format";
    case "other":
      return /^[0-9A-Z]{6,30}$/.test(s) ? null : "format";
  }
}

const TRACKING: Partial<Record<Courier, (awb: string) => string>> = {
  dhl: (n) => `https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id=${n}`,
  fedex: (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`,
  ups: (n) => `https://www.ups.com/track?tracknum=${n}`,
  aramex: (n) => `https://www.aramex.com/track/results?ShipmentNumber=${n}`,
  tnt: (n) => `https://www.tnt.com/express/en_gc/site/shipping-tools/tracking.html?cons=${n}`,
  bluedart: (n) => `https://www.bluedart.com/tracking?awb=${n}`,
};

export function trackingUrl(courier: Courier, awb: string): string | null {
  const fn = TRACKING[courier];
  return fn ? fn(encodeURIComponent(digits(awb).toUpperCase())) : null;
}

/** Allowed status moves. */
export const DISPATCH_MOVES: Record<DispatchStatus, readonly DispatchStatus[]> = {
  prepared: ["sent"],
  sent: ["delivered", "returned"],
  delivered: [],
  returned: ["sent"],
};

export type DispatchProblem = "illegal_move" | "sent_at_required" | "sent_in_future" | "delivered_before_sent" | "delivered_in_future" | "in_transit";

/** Why moving a dispatch to `to` (with these dates) is refused, or null. */
export function dispatchMoveProblem(d: Pick<CourierDispatch, "status" | "sent_at">, to: DispatchStatus, dates: { sent_at?: string | null; delivered_at?: string | null } = {}, now = new Date()): DispatchProblem | null {
  if (to === d.status) return null;
  if (!DISPATCH_MOVES[d.status].includes(to)) return "illegal_move";
  if (to === "sent") {
    const at = dates.sent_at ?? null;
    if (!at) return "sent_at_required";
    if (Date.parse(at) > now.getTime() + 60_000) return "sent_in_future";
  }
  if (to === "delivered") {
    const at = dates.delivered_at ?? now.toISOString();
    if (Date.parse(at) > now.getTime() + 60_000) return "delivered_in_future";
    if (d.sent_at && Date.parse(at) < Date.parse(d.sent_at)) return "delivered_before_sent";
  }
  return null;
}

/** A dispatch in transit can't be archived (the originals are out there). */
export function canArchiveDispatch(d: Pick<CourierDispatch, "status">): boolean {
  return d.status !== "sent";
}

/** Days in transit (delivered or still travelling), whole days, or null before sending. */
export function transitDays(d: Pick<CourierDispatch, "sent_at" | "delivered_at">, now = new Date()): number | null {
  if (!d.sent_at) return null;
  const end = d.delivered_at ? Date.parse(d.delivered_at) : now.getTime();
  return Math.max(0, Math.floor((end - Date.parse(d.sent_at)) / 86_400_000));
}
