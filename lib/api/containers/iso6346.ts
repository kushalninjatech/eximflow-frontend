/**
 * ISO 6346 freight container identification and size/type codes (port of backend `app/validators/container.py`).
 *
 * Container number: owner code (3 letters) + equipment category (U freight, J detachable equipment, Z trailer or
 * chassis) + 6-digit serial + check digit. The check digit is Σ value(cᵢ)·2ⁱ (i = 0…9) mod 11 mod 10, where
 * letters take the values 10…38 skipping multiples of 11 (A=10, B=12 … K=21, L=23 … U=32, V=34 … Z=38). A sum
 * that leaves remainder 10 gives check digit 0: valid, but ISO advises owners not to issue such numbers, so it
 * comes back with a warning.
 *
 * Size/type code (ISO 6346:1995 §4): length + height + 2-character type, e.g. 22G1 = 20 ft, 8 ft 6 in high,
 * general purpose with passive vents. Trade shorthand (40HC, 20RF…) maps to the ISO code when unambiguous.
 */

const SEPARATORS = /[\s\-./]+/g;
const CONTAINER_RE = /^[A-Z]{3}[A-Z]\d{7}$/;

export const CATEGORIES: Readonly<Record<string, string>> = {
  U: "freight container",
  J: "detachable freight container-related equipment",
  Z: "trailer or chassis",
};

const VALUES: Readonly<Record<string, number>> = (() => {
  const out: Record<string, number> = {};
  for (let d = 0; d < 10; d++) out[String(d)] = d;
  let v = 10;
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (v % 11 === 0) v += 1;
    out[c] = v;
    v += 1;
  }
  return out;
})();

/** Strip spaces, dashes, dots and slashes; upper-case. "abcu 123456-5" → "ABCU1234565". */
export function normalizeContainerNumber(raw: string): string {
  return raw.replace(SEPARATORS, "").toUpperCase();
}

function weightedSum(firstTen: string): number {
  let total = 0;
  for (let i = 0; i < firstTen.length; i++) {
    const v = VALUES[firstTen[i]];
    if (v === undefined) throw new Error(`Not an ISO 6346 character: "${firstTen[i]}"`);
    total += v * 2 ** i;
  }
  return total;
}

/** The ISO 6346 check digit (0–9) for owner code + category + serial (10 characters). */
export function containerCheckDigit(firstTen: string): number {
  const v = normalizeContainerNumber(firstTen);
  if (!/^[A-Z]{4}\d{6}$/.test(v)) throw new Error(`Owner code, category and serial expected: "${firstTen}"`);
  return (weightedSum(v) % 11) % 10;
}

/** The full number for owner code + category + serial: withCheckDigit("CSQU305438") → "CSQU3054383". */
export function withCheckDigit(firstTen: string): string {
  const v = normalizeContainerNumber(firstTen);
  return `${v}${containerCheckDigit(v)}`;
}

export type ContainerNumberIssue = "required" | "format" | "category" | "check_digit";

export type ContainerNumberCheck =
  | { ok: true; value: string; /** Remainder 10: valid but discouraged by ISO. */ warning: "check_digit_ten" | null }
  | { ok: false; code: ContainerNumberIssue; value: string; expected?: number; actual?: number };

/** Validate a container number as typed. The backend refuses the same numbers (422) with the same codes. */
export function validateContainerNumber(raw: string | null | undefined): ContainerNumberCheck {
  const value = normalizeContainerNumber(raw ?? "");
  if (!value) return { ok: false, code: "required", value };
  if (!CONTAINER_RE.test(value)) return { ok: false, code: "format", value };
  if (!CATEGORIES[value[3]]) return { ok: false, code: "category", value };
  const total = weightedSum(value.slice(0, 10));
  const expected = (total % 11) % 10;
  const actual = Number(value[10]);
  if (expected !== actual) return { ok: false, code: "check_digit", value, expected, actual };
  return { ok: true, value, warning: total % 11 === 10 ? "check_digit_ten" : null };
}

/** "ABCU1234565" → "ABCU 123456 5" (the marking layout on the container's doors). */
export function formatContainerNumber(value: string): string {
  const v = normalizeContainerNumber(value);
  if (v.length !== 11) return v;
  return `${v.slice(0, 4)} ${v.slice(4, 10)} ${v.slice(10)}`;
}

/* ------------------------------------------------------------------ size / type */

/** First character: length → [label, TEU]. TEU as a decimal string. */
export const LENGTH_CODES: Readonly<Record<string, readonly [string, string]>> = {
  "1": ["10 ft", "0.5"],
  "2": ["20 ft", "1"],
  "3": ["30 ft", "1.5"],
  "4": ["40 ft", "2"],
  L: ["45 ft", "2.25"],
  M: ["48 ft", "2.4"],
};

/** Second character: height (width 8 ft). */
export const HEIGHT_CODES: Readonly<Record<string, string>> = {
  "0": "8 ft",
  "2": "8 ft 6 in",
  "4": "9 ft",
  "5": "9 ft 6 in",
  "6": "over 9 ft 6 in",
  "8": "4 ft 3 in",
  "9": "4 ft or less",
};

/** Third + fourth characters: type group and detail. */
export const TYPE_CODES: Readonly<Record<string, readonly [string, string]>> = {
  G0: ["GP", "General purpose, openings at one or both ends"],
  G1: ["GP", "General purpose with passive vents"],
  G2: ["GP", "General purpose, openings at ends and full side openings"],
  G3: ["GP", "General purpose, openings at ends and partial side openings"],
  V0: ["VH", "Ventilated, non-mechanical vents"],
  V2: ["VH", "Ventilated, mechanical system inside"],
  V4: ["VH", "Ventilated, mechanical system outside"],
  B0: ["BU", "Dry bulk, closed"],
  B1: ["BU", "Dry bulk, airtight"],
  B3: ["BK", "Dry bulk, horizontal discharge, test pressure 150 kPa"],
  B4: ["BK", "Dry bulk, horizontal discharge, test pressure 265 kPa"],
  B5: ["BK", "Dry bulk, tipping discharge, test pressure 150 kPa"],
  B6: ["BK", "Dry bulk, tipping discharge, test pressure 265 kPa"],
  S0: ["SN", "Named cargo: livestock"],
  S1: ["SN", "Named cargo: automobiles"],
  S2: ["SN", "Named cargo: live fish"],
  R0: ["RE", "Refrigerated"],
  R1: ["RT", "Refrigerated and heated"],
  R2: ["RS", "Refrigerated, self-powered"],
  R3: ["RS", "Refrigerated and heated, self-powered"],
  H0: ["HR", "Refrigerated or heated, removable equipment outside"],
  H1: ["HR", "Refrigerated or heated, removable equipment inside"],
  H2: ["HR", "Refrigerated or heated, removable equipment outside"],
  H5: ["HI", "Insulated"],
  H6: ["HI", "Insulated"],
  U0: ["UT", "Open top, openings at one or both ends"],
  U1: ["UT", "Open top, removable top members in end frames"],
  U2: ["UT", "Open top, openings at ends and sides"],
  U3: ["UT", "Open top, openings at ends and sides, removable top members"],
  U4: ["UT", "Open top, openings at ends, partial side openings"],
  U5: ["UT", "Open top, complete fixed side and end walls"],
  P0: ["PL", "Platform"],
  P1: ["PF", "Flat rack, two complete fixed ends"],
  P2: ["PF", "Flat rack, fixed posts"],
  P3: ["PC", "Flat rack, folding complete end structure"],
  P4: ["PC", "Flat rack, folding posts"],
  P5: ["PS", "Open top, open end (skeletal)"],
  T0: ["TN", "Tank, non-dangerous liquids, 45 kPa"],
  T1: ["TN", "Tank, non-dangerous liquids, 150 kPa"],
  T2: ["TN", "Tank, non-dangerous liquids, 265 kPa"],
  T3: ["TD", "Tank, dangerous liquids, 150 kPa"],
  T4: ["TD", "Tank, dangerous liquids, 265 kPa"],
  T5: ["TD", "Tank, dangerous liquids, 400 kPa"],
  T6: ["TD", "Tank, dangerous liquids, 600 kPa"],
  T7: ["TG", "Tank, gases, 910 kPa"],
  T8: ["TG", "Tank, gases, 2200 kPa"],
  T9: ["TG", "Tank, gases, pressure to be decided"],
  A0: ["AS", "Air/surface container"],
};

/** Trade shorthand seen on bookings and BLs → ISO code. Only unambiguous aliases. */
export const TYPE_ALIASES: Readonly<Record<string, string>> = {
  "20GP": "22G1", "20DV": "22G1", "20DC": "22G1", "20ST": "22G1",
  "40GP": "42G1", "40DV": "42G1", "40DC": "42G1", "40ST": "42G1",
  "40HC": "45G1", "40HQ": "45G1",
  "45HC": "L5G1", "45HQ": "L5G1",
  "20RF": "22R1", "20RE": "22R1",
  "40RF": "42R1", "40RH": "45R1", "40HR": "45R1",
  "20OT": "22U1", "40OT": "42U1",
  "20FR": "22P1", "40FR": "42P1",
  "20TK": "22T1",
};

export interface ContainerType {
  code: string;
  length: string;
  height: string;
  group: string;
  description: string;
  /** Twenty-foot equivalent units, decimal string ("2.25" for 45 ft). */
  teu: string;
  isReefer: boolean;
  isHighCube: boolean;
  isTank: boolean;
  isOpenOrFlat: boolean;
}

function cleanType(raw: string): string {
  return raw.replace(SEPARATORS, "").toUpperCase();
}

/** Decode an ISO size/type code (or an unambiguous alias like 40HC); null if unknown. */
export function describeContainerType(raw: string | null | undefined): ContainerType | null {
  if (!raw) return null;
  const cleaned = cleanType(raw);
  const c = TYPE_ALIASES[cleaned] ?? cleaned;
  if (c.length !== 4) return null;
  const length = LENGTH_CODES[c[0]];
  const height = HEIGHT_CODES[c[1]];
  const kind = TYPE_CODES[c.slice(2)];
  if (!length || !height || !kind) return null;
  const detail = c.slice(2);
  return {
    code: c,
    length: length[0],
    height,
    group: kind[0],
    description: `${length[0]} ${height}: ${kind[1]}`,
    teu: length[1],
    isReefer: "RH".includes(c[2]) && detail !== "H5" && detail !== "H6",
    isHighCube: "56".includes(c[1]),
    isTank: c[2] === "T",
    isOpenOrFlat: c[2] === "U" || c[2] === "P",
  };
}

export type ContainerTypeCheck = { ok: true; type: ContainerType } | { ok: false; code: "required" | "type_format" | "type_unknown"; value: string };

export function validateContainerType(raw: string | null | undefined): ContainerTypeCheck {
  const cleaned = cleanType(raw ?? "");
  if (!cleaned) return { ok: false, code: "required", value: cleaned };
  if (cleaned.length !== 4 || !/^[A-Z0-9]+$/.test(cleaned)) return { ok: false, code: "type_format", value: cleaned };
  const type = describeContainerType(cleaned);
  if (!type) return { ok: false, code: "type_unknown", value: cleaned };
  return { ok: true, type };
}

/** Short trade label for an ISO code: 45G1 → "40′ HC", 22R1 → "20′ RF". Falls back to the code. */
export function shortTypeLabel(code: string | null | undefined): string | null {
  const t = describeContainerType(code);
  if (!t) return code ?? null;
  const feet = t.length.replace(" ft", "′");
  const kind = t.isReefer ? "RF" : t.isTank ? "TK" : t.code[2] === "U" ? "OT" : t.code[2] === "P" ? "FR" : t.isHighCube ? "HC" : "GP";
  return `${feet} ${kind}`;
}

/**
 * Typical figures per size/type for hints only (utilisation bars, VGM defaults): tare and maximum gross mass in
 * kg and internal volume in m³. The real tare and CSC maximum are marked on each container; these never replace
 * them on a declaration.
 */
export const TYPICAL_SPECS: Readonly<Record<string, { tareKg: string; maxGrossKg: string; volumeM3: string | null }>> = {
  "22G1": { tareKg: "2200", maxGrossKg: "30480", volumeM3: "33.2" },
  "42G1": { tareKg: "3750", maxGrossKg: "30480", volumeM3: "67.7" },
  "45G1": { tareKg: "3900", maxGrossKg: "30480", volumeM3: "76.3" },
  L5G1: { tareKg: "4800", maxGrossKg: "32500", volumeM3: "86.0" },
  "22R1": { tareKg: "3050", maxGrossKg: "30480", volumeM3: "28.3" },
  "42R1": { tareKg: "4600", maxGrossKg: "34000", volumeM3: "59.3" },
  "45R1": { tareKg: "4800", maxGrossKg: "34000", volumeM3: "67.3" },
  "22U1": { tareKg: "2350", maxGrossKg: "30480", volumeM3: "32.5" },
  "42U1": { tareKg: "3850", maxGrossKg: "30480", volumeM3: "65.9" },
  "22P1": { tareKg: "2700", maxGrossKg: "34000", volumeM3: null },
  "42P1": { tareKg: "5000", maxGrossKg: "45000", volumeM3: null },
  "22T1": { tareKg: "3700", maxGrossKg: "36000", volumeM3: "24.0" },
};

export function typicalSpecs(code: string | null | undefined) {
  const t = describeContainerType(code);
  return t ? (TYPICAL_SPECS[t.code] ?? null) : null;
}
