/**
 * Party bank accounts: identifier checks (IBAN ISO 13616, SWIFT/BIC ISO 9362, account numbers, IFSC), masking,
 * and the change-of-bank-details safeguards (backend bank_account_service.py, ADR 0079):
 *
 * 1. Every new or changed account starts **unverified**. Changing any identifying detail (everything but
 *    `is_default`) resets verification and restarts the cooling period.
 * 2. A **second person** must verify it: someone with `bank:verify` who neither entered nor last changed the
 *    details, recording how (call-back, video call, in person, bank letter) and a note.
 * 3. Money can go to it (`payable`) only when it is live, verified, and its details changed more than the
 *    cooling period ago (72 h). A recent change is flagged on every screen that pays.
 * 4. Nobody changes bank details automatically: an AI proposal becomes an approval that only this same
 *    verification can carry out.
 */
import { mod97 } from "./checksums";
import type { BankVerificationMethod, PartyBankAccount, PartyBankAccountUpdate } from "../types";

export const COOLING_HOURS = 72;
const HOUR_MS = 3_600_000;

/** SWIFT IBAN registry: country → BBAN structure ("8!n10!n" = 8 digits then 10 digits). */
const IBAN_BBAN: Record<string, string> = {
  AD: "4!n4!n12!c", AE: "3!n16!n", AL: "8!n16!c", AT: "5!n11!n", AZ: "4!a20!c", BA: "3!n3!n8!n2!n", BE: "3!n7!n2!n", BG: "4!a4!n2!n8!c",
  BH: "4!a14!c", BI: "5!n5!n11!n2!n", BR: "8!n5!n10!n1!a1!c", BY: "4!c4!n16!c", CH: "5!n12!c", CR: "4!n14!n", CY: "3!n5!n16!c", CZ: "4!n16!n",
  DE: "8!n10!n", DJ: "5!n5!n11!n2!n", DK: "4!n9!n1!n", DO: "4!c20!n", EE: "2!n14!n", EG: "4!n4!n17!n", ES: "4!n4!n1!n1!n10!n", FI: "3!n11!n",
  FK: "2!a12!n", FO: "4!n9!n1!n", FR: "5!n5!n11!c2!n", GB: "4!a6!n8!n", GE: "2!a16!n", GI: "4!a15!c", GL: "4!n9!n1!n", GR: "3!n4!n16!c",
  GT: "4!c20!c", HN: "4!a20!n", HR: "7!n10!n", HU: "3!n4!n1!n15!n1!n", IE: "4!a6!n8!n", IL: "3!n3!n13!n", IQ: "4!a3!n12!n", IS: "4!n2!n6!n10!n",
  IT: "1!a5!n5!n12!c", JO: "4!a4!n18!c", KW: "4!a22!c", KZ: "3!n13!c", LB: "4!n20!c", LC: "4!a24!c", LI: "5!n12!c", LT: "5!n11!n",
  LU: "3!n13!c", LV: "4!a13!c", LY: "3!n3!n15!n", MC: "5!n5!n11!c2!n", MD: "2!c18!c", ME: "3!n13!n2!n", MK: "3!n10!c2!n", MN: "4!n12!n",
  MR: "5!n5!n11!n2!n", MT: "4!a5!n18!c", MU: "4!a2!n2!n12!n3!n3!a", NI: "4!a20!n", NL: "4!a10!n", NO: "4!n6!n1!n", OM: "3!n16!c", PK: "4!a16!c",
  PL: "8!n16!n", PS: "4!a21!c", PT: "4!n4!n11!n2!n", QA: "4!a21!c", RO: "4!a16!c", RS: "3!n13!n2!n", RU: "9!n5!n15!c", SA: "2!n18!c",
  SC: "4!a2!n2!n16!n3!a", SD: "2!n12!n", SE: "3!n16!n1!n", SI: "5!n8!n2!n", SK: "4!n6!n10!n", SM: "1!a5!n5!n12!c", SO: "4!n3!n12!n", ST: "4!n4!n11!n2!n",
  SV: "4!a20!n", TL: "3!n14!n2!n", TN: "2!n3!n13!n2!n", TR: "5!n1!n16!c", UA: "6!n19!c", VA: "3!n15!n", VG: "4!a16!n", XK: "4!n10!n2!n", YE: "4!a4!n18!c",
};

const CLASS: Record<string, string> = { n: "[0-9]", a: "[A-Z]", c: "[A-Z0-9]" };
function bbanParts(spec: string): [number, string][] {
  return [...spec.matchAll(/(\d+)!([nac])/g)].map((m) => [Number(m[1]), m[2]]);
}
function bbanRegex(spec: string): RegExp {
  return new RegExp(`^${bbanParts(spec).map(([n, k]) => `${CLASS[k]}{${n}}`).join("")}$`);
}

/** Countries whose accounts are identified by an IBAN. */
export function usesIban(country: string): boolean {
  return country.toUpperCase() in IBAN_BBAN;
}

/** Total IBAN length for a country (DE 22, GB 22, AE 23, BR 29…), or null. */
export function ibanLength(country: string): number | null {
  const spec = IBAN_BBAN[country.toUpperCase()];
  return spec ? 4 + bbanParts(spec).reduce((s, [n]) => s + n, 0) : null;
}

export type BankIssueCode =
  | "iban_format"
  | "iban_country"
  | "iban_length"
  | "iban_bban_format"
  | "iban_checksum"
  | "bic_format"
  | "bic_country_mismatch"
  | "account_number_invalid"
  | "ifsc_invalid"
  | "number_required"
  | "routing_type_invalid";

export interface BankCheck {
  ok: boolean;
  value: string | null;
  code?: BankIssueCode;
  /** A test BIC (location code's second character is 0). */
  warning?: "bic_test";
  params?: Record<string, string | number>;
}

export function normalizeIban(raw: string): string {
  const v = raw.replace(/[\s\-.]+/g, "").toUpperCase();
  return v.startsWith("IBAN") ? v.slice(4) : v;
}

/** IBAN: country + 2 check digits + BBAN; the whole number mod 97 must be 1 (ISO 7064 MOD 97-10). */
export function validateIban(raw: string): BankCheck {
  const v = normalizeIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(v)) return { ok: false, value: null, code: "iban_format" };
  const cc = v.slice(0, 2);
  const spec = IBAN_BBAN[cc];
  if (!spec) return { ok: false, value: v, code: "iban_country", params: { country: cc } };
  const expected = ibanLength(cc) as number;
  if (v.length !== expected) return { ok: false, value: v, code: "iban_length", params: { country: cc, expected, actual: v.length } };
  if (!bbanRegex(spec).test(v.slice(4))) return { ok: false, value: v, code: "iban_bban_format", params: { country: cc } };
  if (mod97(v.slice(4) + v.slice(0, 4)) !== 1) return { ok: false, value: v, code: "iban_checksum" };
  return { ok: true, value: v };
}

/** Two check digits for a country + BBAN (to build test IBANs and explain a typo). */
export function ibanCheckDigits(country: string, bban: string): string {
  return String(98 - mod97(`${bban}${country}00`)).padStart(2, "0");
}

/** Print form: groups of four. */
export function formatIban(value: string): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, "$1 ");
}

export function normalizeBic(raw: string): string {
  return raw.replace(/[\s\-.]+/g, "").toUpperCase();
}

/** SWIFT/BIC: 4 institution + 2 country + 2 location (+ 3 branch). With `expectedCountry` a foreign BIC is refused. */
export function validateBic(raw: string, expectedCountry?: string | null): BankCheck {
  const v = normalizeBic(raw);
  if (!/^[A-Z0-9]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(v)) return { ok: false, value: null, code: "bic_format" };
  const cc = v.slice(4, 6);
  if (expectedCountry && cc !== expectedCountry.toUpperCase()) return { ok: false, value: v, code: "bic_country_mismatch", params: { actual: cc, expected: expectedCountry.toUpperCase() } };
  return v[7] === "0" ? { ok: true, value: v, warning: "bic_test" } : { ok: true, value: v };
}

/** 8-character BIC → 11 with the head-office branch XXX. */
export function bic11(value: string): string {
  const v = normalizeBic(value);
  return v.length === 8 ? `${v}XXX` : v;
}

export function normalizeAccountNumber(raw: string): string {
  return raw.replace(/\s+/g, "").replace(/-/g, "").toUpperCase();
}

export function validateAccountNumber(raw: string): BankCheck {
  const v = normalizeAccountNumber(raw);
  return /^[A-Z0-9]{4,34}$/.test(v) ? { ok: true, value: v } : { ok: false, value: null, code: "account_number_invalid" };
}

/** India's IFSC: 4 letters, a zero, 6 letters or digits. */
export function validateIfsc(raw: string): BankCheck {
  const v = raw.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? { ok: true, value: v } : { ok: false, value: null, code: "ifsc_invalid" };
}

/**
 * Local routing codes by country, offered as `routing_type` (the backend accepts any `[A-Z0-9_]{2,16}`; only IFSC
 * has a shape check there). Global: none of these is assumed for a country not listed.
 */
export const ROUTING_TYPES: Record<string, { type: string; label: string; pattern?: RegExp }[]> = {
  IN: [{ type: "IFSC", label: "IFSC", pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/ }],
  US: [{ type: "ABA", label: "ABA routing number", pattern: /^\d{9}$/ }, { type: "FEDWIRE", label: "Fedwire" }],
  GB: [{ type: "SORT_CODE", label: "Sort code", pattern: /^\d{6}$/ }],
  AU: [{ type: "BSB", label: "BSB", pattern: /^\d{6}$/ }],
  CA: [{ type: "TRANSIT", label: "Transit and institution number", pattern: /^\d{8,9}$/ }],
  ZA: [{ type: "BRANCH_CODE", label: "Branch code", pattern: /^\d{6}$/ }],
  CN: [{ type: "CNAPS", label: "CNAPS code", pattern: /^\d{12}$/ }],
  KE: [{ type: "BRANCH_CODE", label: "Bank and branch code", pattern: /^\d{5}$/ }],
};

export type BankField = "iban" | "swift_bic" | "intermediary_swift" | "account_number" | "routing_code" | "routing_type" | "_";
export interface BankIssue {
  field: BankField;
  code: BankIssueCode;
  params?: Record<string, string | number>;
}

type BankValues = {
  iban?: string | null;
  swift_bic?: string | null;
  intermediary_swift?: string | null;
  account_number?: string | null;
  routing_code?: string | null;
  routing_type?: string | null;
  country?: string | null;
};

/**
 * Validate and normalise the identifying fields present (backend `normalise_bank_values`). The account's own
 * BIC must be from the IBAN's country (or the account's country without an IBAN); the intermediary may be foreign.
 */
export function normalizeBankValues<T extends BankValues>(values: T, country: string): { values: T; issues: BankIssue[]; warnings: BankIssue[] } {
  const out = { ...values };
  const issues: BankIssue[] = [];
  const warnings: BankIssue[] = [];
  if (out.account_number) {
    const r = validateAccountNumber(out.account_number);
    if (r.ok) out.account_number = r.value;
    else issues.push({ field: "account_number", code: r.code! });
  }
  if (out.iban) {
    const r = validateIban(out.iban);
    if (r.ok) out.iban = r.value;
    else issues.push({ field: "iban", code: r.code!, params: r.params });
  }
  const expected = out.iban && issues.every((i) => i.field !== "iban") ? out.iban.slice(0, 2) : country;
  for (const field of ["swift_bic", "intermediary_swift"] as const) {
    const raw = out[field];
    if (!raw) continue;
    const r = validateBic(raw, field === "swift_bic" ? expected : null);
    if (r.ok) {
      out[field] = r.value;
      if (r.warning) warnings.push({ field, code: "bic_format", params: { test: 1 } });
    } else issues.push({ field, code: r.code!, params: r.params });
  }
  if (out.routing_type && !/^[A-Z0-9_]{2,16}$/.test(out.routing_type)) issues.push({ field: "routing_type", code: "routing_type_invalid" });
  if (out.routing_code) {
    const code = out.routing_code.replace(/\s+/g, "").toUpperCase();
    if (out.routing_type === "IFSC" && !validateIfsc(code).ok) issues.push({ field: "routing_code", code: "ifsc_invalid" });
    else out.routing_code = code;
  }
  return { values: out, issues, warnings };
}

/** An account needs its number or its IBAN. */
export function hasAccountIdentifier(v: { account_number?: string | null; iban?: string | null }): boolean {
  return !!(v.account_number || v.iban);
}

/** English text for an issue (the catalogue `parties.bank.issues.<code>` carries the same). */
export function bankIssueText(code: BankIssueCode, params: Record<string, string | number> = {}): string {
  switch (code) {
    case "iban_format":
      return "An IBAN starts with a 2-letter country code and 2 check digits.";
    case "iban_country":
      return `${params.country} doesn't use IBANs. Enter the account number instead.`;
    case "iban_length":
      return `An IBAN from ${params.country} has ${params.expected} characters; this one has ${params.actual}.`;
    case "iban_bban_format":
      return `The bank and account part doesn't match the ${params.country} IBAN format.`;
    case "iban_checksum":
      return "The IBAN check digits don't match. Check for a typo.";
    case "bic_format":
      return "A SWIFT/BIC has 8 or 11 characters: bank, country, location (and branch).";
    case "bic_country_mismatch":
      return `This SWIFT/BIC is from ${params.actual}, but the account is in ${params.expected}.`;
    case "account_number_invalid":
      return "An account number has 4 to 34 letters and digits.";
    case "ifsc_invalid":
      return "An IFSC has 11 characters: 4 letters, a zero, then 6 letters or digits.";
    case "number_required":
      return "Add the account number or the IBAN.";
    case "routing_type_invalid":
      return "Choose a routing code type.";
  }
}

/* ---------------- masking ---------------- */

/** The backend's `mask_tail`: spaces dropped, all but the last 4 become "••••"; short values (≤ 6) fully masked. */
export function maskTail(value: string | null | undefined, visible = 4): string | null {
  if (value === null || value === undefined) return null;
  const compact = value.replace(/\s+/g, "");
  if (!compact) return compact;
  if (compact.length <= visible + 2) return "•".repeat(compact.length);
  return `${"•".repeat(4)}${compact.slice(-visible)}`;
}

/** Last 4 characters (spaces dropped), only for values longer than 6. */
export function last4(value: string | null | undefined): string | null {
  if (!value) return null;
  const compact = value.replace(/\s+/g, "");
  return compact.length > 6 ? compact.slice(-4) : null;
}

export const MASKED_FIELDS = ["account_number", "iban", "swift_bic", "routing_code", "intermediary_swift"] as const;

/* ---------------- verification safeguards ---------------- */

/** Fields whose change does NOT reset verification. */
export const NON_DETAIL_FIELDS: ReadonlySet<string> = new Set(["is_default"]);

/** True when an update changes any identifying detail (and so resets verification). */
export function changesBankDetails(before: Partial<PartyBankAccount>, patch: PartyBankAccountUpdate): boolean {
  return Object.entries(patch).some(([k, v]) => !NON_DETAIL_FIELDS.has(k) && v !== undefined && (before as Record<string, unknown>)[k] !== v);
}

export function recentlyChanged(detailsChangedAt: string, now: number = Date.now(), coolingHours = COOLING_HOURS): boolean {
  return now - new Date(detailsChangedAt).getTime() < coolingHours * HOUR_MS;
}

/** When the cooling period ends (ISO), for "Payable from 14:20 on 5 Dec". */
export function coolingEndsAt(detailsChangedAt: string, coolingHours = COOLING_HOURS): string {
  return new Date(new Date(detailsChangedAt).getTime() + coolingHours * HOUR_MS).toISOString();
}

export function isPayable(a: { archived_at: string | null; verification_status: string; details_changed_at: string }, now: number = Date.now()): boolean {
  return a.archived_at === null && a.verification_status === "verified" && !recentlyChanged(a.details_changed_at, now);
}

export type VerifyRefusal = "no_permission" | "archived" | "already_verified" | "second_person_required";

/**
 * Whether `actor` may verify this account, and why not. Mirrors the backend's order: permission, archived,
 * already verified, then the second-person rule (not whoever entered or last changed the details).
 */
export function verifyRefusal(
  account: Pick<PartyBankAccount, "archived_at" | "verification_status" | "details_changed_by"> & { created_by?: string | null },
  actor: { id: string; permissions: readonly string[] },
): VerifyRefusal | null {
  if (!actor.permissions.includes("bank:verify")) return "no_permission";
  if (account.archived_at) return "archived";
  if (account.verification_status === "verified") return "already_verified";
  if (actor.id === account.details_changed_by || (account.created_by && actor.id === account.created_by)) return "second_person_required";
  return null;
}

export const VERIFY_REFUSAL_TEXT: Record<VerifyRefusal, string> = {
  no_permission: "Only finance or an owner can verify bank accounts.",
  archived: "This bank account is archived.",
  already_verified: "This bank account is already verified.",
  second_person_required: "Someone other than the person who entered or last changed these bank details must verify them.",
};

export const VERIFICATION_METHODS: readonly BankVerificationMethod[] = ["call_back", "video_call", "in_person", "bank_letter", "other"];

/** The note a verifier writes: 3 to 500 characters (who was called, on which number taken from where). */
export function verifyNoteIssue(note: string): "too_short" | "too_long" | null {
  const n = note.trim().length;
  if (n < 3) return "too_short";
  if (n > 500) return "too_long";
  return null;
}

export type BankAccountState = "archived" | "unverified" | "cooling" | "payable";

/** One state for the badge: archived → unverified → cooling (verified but changed < 72 h ago) → payable. */
export function bankAccountState(a: Pick<PartyBankAccount, "archived_at" | "verification_status" | "details_changed_at">, now: number = Date.now()): BankAccountState {
  if (a.archived_at) return "archived";
  if (a.verification_status !== "verified") return "unverified";
  if (recentlyChanged(a.details_changed_at, now)) return "cooling";
  return "payable";
}

/** The identifier to show on one line: IBAN (grouped) or account number, masked when the API masked it. */
export function accountIdentifier(a: Pick<PartyBankAccount, "iban" | "account_number" | "account_last4" | "masked">): string {
  if (a.iban) return a.masked ? a.iban : formatIban(a.iban);
  if (a.account_number) return a.account_number;
  return a.account_last4 ? `•••• ${a.account_last4}` : "";
}

/** Default account per currency: the first live account of a currency becomes its default (backend rule). */
export function shouldBecomeDefault(existing: readonly Pick<PartyBankAccount, "currency" | "archived_at">[], currency: string, requested: boolean): boolean {
  return requested || !existing.some((a) => a.currency === currency && !a.archived_at);
}
