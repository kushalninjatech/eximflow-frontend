/**
 * Check-digit algorithms (port of the backend's app/validators/checksums.py). Pure integer arithmetic over
 * normalised strings; callers decide whether a failure is an error or a warning.
 */

export const DIGITS = "0123456789";
export const ALNUM36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Σ digit × weight, pairing from the left. */
export function weightedSum(digits: string, weights: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < Math.min(digits.length, weights.length); i++) total += Number(digits[i]) * weights[i];
  return total;
}

/** Luhn mod-N checksum over the whole string (ISO/IEC 7812-1 for N = 10). Valid numbers give 0. */
export function luhnChecksum(number: string, alphabet = DIGITS): number {
  const n = alphabet.length;
  let total = 0;
  [...number].reverse().forEach((ch, i) => {
    let v = alphabet.indexOf(ch);
    if (i % 2 === 1) {
      v *= 2;
      v = Math.floor(v / n) + (v % n);
    }
    total += v;
  });
  return total % n;
}

export function luhnCheckChar(payload: string, alphabet = DIGITS): string {
  const n = alphabet.length;
  return alphabet[(n - luhnChecksum(payload + alphabet[0], alphabet)) % n];
}

export function luhnValid(number: string, alphabet = DIGITS): boolean {
  return number.length > 0 && [...number].every((c) => alphabet.includes(c)) && luhnChecksum(number, alphabet) === 0;
}

/** ISO 7064 / ISO 13616 letter expansion: digits stay, A=10 … Z=35. */
export function alnumToDigits(text: string): string {
  return [...text].map((c) => String(ALNUM36.indexOf(c))).join("");
}

/** Remainder mod 97 of the letter-expanded number, computed in chunks (no BigInt needed). */
export function mod97(text: string): number {
  const expanded = alnumToDigits(text);
  let rem = 0;
  for (let i = 0; i < expanded.length; i += 7) rem = Number(`${rem}${expanded.slice(i, i + 7)}`) % 97;
  return rem;
}

/** ISO 7064 MOD 11,10 check digit (DE VAT, HR OIB). */
export function iso7064Mod11_10(payload: string): string {
  let product = 10;
  for (const d of payload) {
    let s = (Number(d) + product) % 10;
    if (s === 0) s = 10;
    product = (2 * s) % 11;
  }
  return String((11 - product) % 10);
}
