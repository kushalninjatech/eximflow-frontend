/**
 * UN/ECE Recommendation 20 units the shipment-ops screens convert between (backend `app/validators/units.py`):
 * masses (KGM, GRM, TNE, LBR), volumes (MTQ, LTR, FTQ) and lengths (MTR, CMT, MMT, FOT, INH). Conversions are
 * exact (`value × from.factor ÷ to.factor`), like the backend's `convert`.
 *
 *   convert("1000", "LBR", "KGM")   // 453.59237
 *   inUnit("20", "TNE", "KGM")      // "20000.0000" (rounded to 4 places, the API's precision)
 */
import { dec, div, fixed, mul, type Dec, type DecInput } from "./decimal";

export type Dimension = "mass" | "volume" | "length";

export interface UnitInfo {
  code: string;
  symbol: string;
  dimension: Dimension;
  /** In the dimension's base unit (kg, m³, m). */
  factor: string;
}

const FT = "0.3048";
const IN = "0.0254";

export const UNITS: Readonly<Record<string, UnitInfo>> = {
  KGM: { code: "KGM", symbol: "kg", dimension: "mass", factor: "1" },
  GRM: { code: "GRM", symbol: "g", dimension: "mass", factor: "0.001" },
  TNE: { code: "TNE", symbol: "t", dimension: "mass", factor: "1000" },
  LBR: { code: "LBR", symbol: "lb", dimension: "mass", factor: "0.45359237" },
  MTQ: { code: "MTQ", symbol: "m³", dimension: "volume", factor: "1" },
  LTR: { code: "LTR", symbol: "l", dimension: "volume", factor: "0.001" },
  FTQ: { code: "FTQ", symbol: "ft³", dimension: "volume", factor: "0.028316846592" },
  MTR: { code: "MTR", symbol: "m", dimension: "length", factor: "1" },
  CMT: { code: "CMT", symbol: "cm", dimension: "length", factor: "0.01" },
  MMT: { code: "MMT", symbol: "mm", dimension: "length", factor: "0.001" },
  FOT: { code: "FOT", symbol: "ft", dimension: "length", factor: FT },
  INH: { code: "INH", symbol: "in", dimension: "length", factor: IN },
};

export const MASS_UNITS = ["KGM", "GRM", "TNE", "LBR"] as const;
export const VOLUME_UNITS = ["MTQ", "LTR", "FTQ"] as const;
export const LENGTH_UNITS = ["MTR", "CMT", "MMT", "FOT", "INH"] as const;

/** Trade shorthand → Rec 20 code (the backend's alias table, the parts these screens meet). */
const ALIASES: Readonly<Record<string, string>> = {
  KG: "KGM", KGS: "KGM", KILO: "KGM", KILOS: "KGM", KILOGRAM: "KGM", KILOGRAMS: "KGM",
  G: "GRM", GM: "GRM", GMS: "GRM", GRAM: "GRM", GRAMS: "GRM",
  MT: "TNE", T: "TNE", TONNE: "TNE", TONNES: "TNE", MTS: "TNE",
  LB: "LBR", LBS: "LBR", POUND: "LBR", POUNDS: "LBR",
  M3: "MTQ", "M³": "MTQ", CBM: "MTQ",
  L: "LTR", LT: "LTR", LTRS: "LTR", LITRE: "LTR", LITRES: "LTR", LITER: "LTR", LITERS: "LTR",
  FT3: "FTQ", "FT³": "FTQ", CFT: "FTQ",
  M: "MTR", METRE: "MTR", METRES: "MTR", METER: "MTR", METERS: "MTR",
  CM: "CMT", CMS: "CMT",
  MM: "MMT",
  FT: "FOT", FEET: "FOT", FOOT: "FOT",
  IN: "INH", INCH: "INH", INCHES: "INH",
};

/** The Rec 20 code for a unit as typed ("kgs" → "KGM"), or null when we don't know it. */
export function normalizeUnit(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw.trim().toUpperCase();
  if (UNITS[key]) return key;
  return ALIASES[key] ?? null;
}

export function unitInfo(code: string | null | undefined): UnitInfo | null {
  const c = normalizeUnit(code);
  return c ? UNITS[c] : null;
}

export function isMassUnit(code: string | null | undefined): boolean {
  return unitInfo(code)?.dimension === "mass";
}

export function isVolumeUnit(code: string | null | undefined): boolean {
  return unitInfo(code)?.dimension === "volume";
}

export function isLengthUnit(code: string | null | undefined): boolean {
  return unitInfo(code)?.dimension === "length";
}

export class IncompatibleUnitsError extends Error {
  constructor(from: string, to: string) {
    super(`${from} -> ${to}`);
    this.name = "IncompatibleUnitsError";
  }
}

/** Exact conversion between units of the same dimension. */
export function convert(value: DecInput, from: string, to: string): Dec {
  const src = unitInfo(from);
  const dst = unitInfo(to);
  if (!src || !dst) throw new Error(`Unknown unit: ${!src ? from : to}`);
  if (src.dimension !== dst.dimension) throw new IncompatibleUnitsError(src.code, dst.code);
  if (src.code === dst.code) return dec(value);
  return div(mul(value, src.factor), dst.factor);
}

/** `convert` rounded to the API's 4 places; null in, null out (backend `in_unit`). */
export function inUnit(value: DecInput | null | undefined, from: string | null | undefined, to: string): string | null {
  if (value === null || value === undefined || value === "" || !from) return null;
  return fixed(convert(value, from, to), 4);
}

/** Weight in kilograms (null when the value or unit is missing). */
export function toKg(value: DecInput | null | undefined, unit: string | null | undefined): Dec | null {
  if (value === null || value === undefined || value === "" || !unit) return null;
  return convert(value, unit, "KGM");
}
