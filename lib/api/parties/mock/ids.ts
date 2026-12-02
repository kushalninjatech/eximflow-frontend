/**
 * Builders for synthetic fixture identifiers. Every value is computed so it passes the same check digits the
 * backend runs (GSTIN, EU VAT, IBAN, USCC, …); none belongs to a real company.
 */
import { ALNUM36, iso7064Mod11_10, luhnCheckChar, weightedSum } from "../logic/checksums";
import { ibanCheckDigits } from "../logic/banking";
import { corporateNumberCheckDigit, mstCheckDigitOk, usccCheckChar } from "../logic/tax-ids";

function hash32(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Deterministic UUID (v4 layout) from a seed, so fixture ids are stable across reloads and tests. */
export function uid(seed: string): string {
  const hex = [0, 1, 2, 3].map((i) => hash32(seed, Math.imul(i + 1, 0x9e3779b9)).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${"89ab"[parseInt(hex[16], 16) % 4]}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** A fresh id for records created in the demo. */
export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : uid(`${Date.now()}-${Math.random()}`);
}

export const gstin = (state: string, pan: string, entity = "1") => {
  const payload = `${state}${pan}${entity}Z`;
  return payload + luhnCheckChar(payload, ALNUM36);
};

export const deVat = (d8: string) => `DE${d8}${iso7064Mod11_10(d8)}`;

/** NL VAT (BSN-style check on the 9 digits) + B01. Bumps the 8th digit until the check digit is 0–9. */
export function nlVat(d8: string): string {
  let base = d8;
  for (;;) {
    const s = [...base].reduce((acc, d, i) => acc + (9 - i) * Number(d), 0) % 11;
    if (s < 10) return `NL${base}${s}B01`;
    base = base.slice(0, 7) + String((Number(base[7]) + 1) % 10);
  }
}

export const itVat = (d7: string, office = "015") => {
  const payload = `${d7}${office}`;
  return `IT${payload}${luhnCheckChar(payload)}`;
};

/** ES CIF for a company: letter + 7 digits + Luhn check digit. */
export const esVat = (letter: string, d7: string) => `ES${letter}${d7}${luhnCheckChar(d7)}`;

/** FR: key = (12 + 3 × (SIREN mod 97)) mod 97. */
export const frVat = (siren: string) => `FR${String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, "0")}${siren}`;

/** PL NIP: weights 6 5 7 2 3 4 5 6 7, check = sum mod 11 (bumps the last digit until it isn't 10). */
export function plVat(d9: string): string {
  let base = d9;
  for (;;) {
    const c = weightedSum(base, [6, 5, 7, 2, 3, 4, 5, 6, 7]) % 11;
    if (c < 10) return `PL${base}${c}`;
    base = base.slice(0, 8) + String((Number(base[8]) + 1) % 10);
  }
}

export function mst(d9: string): string {
  let base = d9;
  for (;;) {
    for (let c = 0; c <= 9; c++) if (mstCheckDigitOk(`${base}${c}`)) return `${base}${c}`;
    base = base.slice(0, 8) + String((Number(base[8]) + 1) % 10);
  }
}

export const uscc = (first17: string) => first17 + usccCheckChar(first17);
export const jpCorporate = (base12: string) => `${corporateNumberCheckDigit(base12)}${base12}`;

export const iban = (country: string, bban: string) => `${country}${ibanCheckDigits(country, bban)}${bban}`;
