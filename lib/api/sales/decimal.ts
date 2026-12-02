/**
 * Exact decimal arithmetic for the sales domains (CLAUDE.md rule 3: money is never a float).
 *
 * A `Dec` is an integer `units` scaled by 10^-`scale` ("12.50" = 1250 at scale 2). Addition,
 * subtraction and multiplication are exact; division keeps `DIV_SCALE` fractional digits, which is
 * far beyond any currency or 4-decimal unit price, and the backend's own maths (Python `Decimal`,
 * precision 80) rounds only when an amount is printed. Rounding is half-up (away from zero on a
 * tie), the commercial rounding the backend uses (`ROUND_HALF_UP`).
 *
 * The target is ES2017, so BigInt literals (`10n`) are not available: use `BigInt(10)`.
 */

const ZERO_N = BigInt(0);
const ONE_N = BigInt(1);
const TEN_N = BigInt(10);
const TWO_N = BigInt(2);

/** Fractional digits kept by `div`. */
export const DIV_SCALE = 40;

const DECIMAL_RE = /^([+-])?(\d*)(?:\.(\d*))?$/;

function pow10(n: number): bigint {
  return TEN_N ** BigInt(n);
}

export class Dec {
  readonly units: bigint;
  readonly scale: number;

  constructor(units: bigint, scale: number) {
    if (scale < 0 || !Number.isInteger(scale)) throw new Error(`Bad scale ${scale}`);
    this.units = units;
    this.scale = scale;
  }

  static readonly ZERO = new Dec(ZERO_N, 0);
  static readonly ONE = new Dec(ONE_N, 0);
  static readonly HUNDRED = new Dec(BigInt(100), 0);

  /** Parse "1234.5", "-0.25", "7", "1e3" is refused (no exponents), "1,000" is refused (no grouping). */
  static parse(value: string): Dec {
    const text = value.trim();
    const m = DECIMAL_RE.exec(text);
    if (!m || (m[2] === "" && (m[3] === undefined || m[3] === ""))) throw new DecimalError(value);
    const [, sign, int = "", frac = ""] = m;
    const units = BigInt((int || "0") + frac);
    return new Dec(sign === "-" ? -units : units, frac.length);
  }

  /** Strict check without throwing: is this text a plain decimal number? */
  static isDecimal(value: string): boolean {
    const m = DECIMAL_RE.exec(value.trim());
    return !!m && !(m[2] === "" && (m[3] === undefined || m[3] === ""));
  }

  private align(other: Dec): [bigint, bigint, number] {
    if (this.scale === other.scale) return [this.units, other.units, this.scale];
    if (this.scale > other.scale) return [this.units, other.units * pow10(this.scale - other.scale), this.scale];
    return [this.units * pow10(other.scale - this.scale), other.units, other.scale];
  }

  add(other: DecLike): Dec {
    const [a, b, s] = this.align(dec(other));
    return new Dec(a + b, s);
  }

  sub(other: DecLike): Dec {
    const [a, b, s] = this.align(dec(other));
    return new Dec(a - b, s);
  }

  mul(other: DecLike): Dec {
    const o = dec(other);
    return new Dec(this.units * o.units, this.scale + o.scale).trim(DIV_SCALE * 2);
  }

  /** Division to `DIV_SCALE` places (half-up). Throws on division by zero. */
  div(other: DecLike, scale = DIV_SCALE): Dec {
    const o = dec(other);
    if (o.units === ZERO_N) throw new Error("Division by zero");
    // (a / 10^sa) / (b / 10^sb) = a * 10^(sb + scale + 1 - sa) / b, at scale + 1 digits, then round.
    const shift = o.scale + scale + 1 - this.scale;
    let num = this.units;
    let den = o.units;
    if (shift >= 0) num *= pow10(shift);
    else den *= pow10(-shift);
    const q = num / den; // truncates toward zero
    return roundUnits(new Dec(q, scale + 1), scale);
  }

  neg(): Dec {
    return new Dec(-this.units, this.scale);
  }

  abs(): Dec {
    return this.units < ZERO_N ? this.neg() : this;
  }

  cmp(other: DecLike): -1 | 0 | 1 {
    const [a, b] = this.align(dec(other));
    return a < b ? -1 : a > b ? 1 : 0;
  }

  eq(other: DecLike): boolean {
    return this.cmp(other) === 0;
  }
  lt(other: DecLike): boolean {
    return this.cmp(other) < 0;
  }
  lte(other: DecLike): boolean {
    return this.cmp(other) <= 0;
  }
  gt(other: DecLike): boolean {
    return this.cmp(other) > 0;
  }
  gte(other: DecLike): boolean {
    return this.cmp(other) >= 0;
  }
  isZero(): boolean {
    return this.units === ZERO_N;
  }
  isNegative(): boolean {
    return this.units < ZERO_N;
  }
  isPositive(): boolean {
    return this.units > ZERO_N;
  }

  /** Round to `places` fractional digits, half-up (away from zero on a tie). */
  round(places: number): Dec {
    return roundUnits(this, places);
  }

  /** True when rounding to `places` would change the value (e.g. "1.005" in USD). */
  hasMoreDigitsThan(places: number): boolean {
    return !this.round(places).eq(this);
  }

  /** Drop trailing zeros, keeping at least `minScale` places; never more than `maxScale` (rounded). */
  trim(maxScale = DIV_SCALE * 2, minScale = 0): Dec {
    let d: Dec = this.scale > maxScale ? roundUnits(this, maxScale) : this;
    let { units, scale } = d;
    while (scale > minScale && units % TEN_N === ZERO_N) {
      units /= TEN_N;
      scale -= 1;
    }
    d = new Dec(units, scale);
    return d;
  }

  /** Fixed-point text with exactly `places` digits after the point (rounded half-up). */
  toFixed(places: number): string {
    const r = places >= this.scale ? new Dec(this.units * pow10(places - this.scale), places) : roundUnits(this, places);
    return format(r.units, r.scale);
  }

  /** Shortest plain text ("12.5", "-3", "0.0001"). */
  toString(): string {
    const t = this.trim();
    return format(t.units, t.scale);
  }

  toJSON(): string {
    return this.toString();
  }
}

export type DecLike = Dec | string | number | bigint;

export class DecimalError extends Error {
  constructor(value: unknown) {
    super(`Not a decimal number: "${String(value)}"`);
    this.name = "DecimalError";
  }
}

/** Coerce to `Dec`. Numbers must be safe integers or finite values written exactly by `String()`. */
export function dec(value: DecLike): Dec {
  if (value instanceof Dec) return value;
  if (typeof value === "bigint") return new Dec(value, 0);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new DecimalError(value);
    const text = String(value);
    if (/e/i.test(text)) throw new DecimalError(value);
    return Dec.parse(text);
  }
  return Dec.parse(value);
}

/** `dec()` for optional values: null/undefined/"" stay null. */
export function decOrNull(value: DecLike | null | undefined): Dec | null {
  if (value === null || value === undefined || value === "") return null;
  return dec(value);
}

/** Exact sum. */
export function sum(values: readonly DecLike[]): Dec {
  return values.reduce<Dec>((acc, v) => acc.add(v), Dec.ZERO);
}

export function min(a: DecLike, b: DecLike): Dec {
  const x = dec(a);
  const y = dec(b);
  return x.lte(y) ? x : y;
}

export function max(a: DecLike, b: DecLike): Dec {
  const x = dec(a);
  const y = dec(b);
  return x.gte(y) ? x : y;
}

function roundUnits(d: Dec, places: number): Dec {
  if (places >= d.scale) return d;
  const step = pow10(d.scale - places);
  const neg = d.units < ZERO_N;
  const abs = neg ? -d.units : d.units;
  const q = abs / step;
  const r = abs % step;
  const rounded = r * TWO_N >= step ? q + ONE_N : q;
  return new Dec(neg ? -rounded : rounded, places);
}

function format(units: bigint, scale: number): string {
  const neg = units < ZERO_N;
  const abs = (neg ? -units : units).toString();
  if (scale === 0) return (neg && abs !== "0" ? "-" : "") + abs;
  const padded = abs.padStart(scale + 1, "0");
  const int = padded.slice(0, padded.length - scale);
  const frac = padded.slice(padded.length - scale);
  const isZero = /^0*$/.test(abs);
  return `${neg && !isZero ? "-" : ""}${int}.${frac}`;
}
