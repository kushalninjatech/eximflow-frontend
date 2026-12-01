/**
 * Company bank accounts (SET-04, ONB-02): check digits and normalisation mirrored from the backend
 * (`bank_account_service.normalise_bank_values`, `validators/banking.py`), masking, defaults per currency.
 */
import type { Schema } from "@/lib/api/core/typed";
import type { Defaulted } from "@/lib/api/setup/adapter";

export type BankAccount = Schema<"CompanyBankAccountRead">;
/** Create body; `kind` and `is_default` default on the server. */
export type BankAccountCreate = Defaulted<Schema<"CompanyBankAccountCreate">, "kind" | "is_default">;
export type BankAccountUpdate = Schema<"CompanyBankAccountUpdate">;
export type BankAccountKind = Schema<"BankAccountKind">;

export const MASK = "•";

export const KIND_LABELS: Record<BankAccountKind, string> = {
  current: "Current",
  eefc: "EEFC (foreign currency, India)",
  savings: "Savings",
  foreign_currency: "Foreign currency",
  other: "Other",
};

/** IBAN length per country (SWIFT IBAN registry, the countries our customers bank in most). */
export const IBAN_LENGTHS: Record<string, number> = {
  AE: 23, AT: 20, BE: 16, BH: 22, BR: 29, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, EG: 29, ES: 24, FI: 18,
  FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IL: 23, IT: 27, JO: 30, KW: 30, LT: 20, LU: 20, LV: 21, MA: 28,
  MT: 31, NL: 18, NO: 15, PK: 24, PL: 28, PT: 25, QA: 29, RO: 24, SA: 24, SE: 24, SI: 19, SK: 24, TN: 24, TR: 26,
};

export function compact(value: string): string {
  return value.replace(/[\s-]+/g, "").toUpperCase();
}

export type CheckResult = { ok: true; value: string } | { ok: false; message: string };

/** ISO 13616 IBAN: country, length, mod-97 = 1. */
export function checkIban(raw: string): CheckResult {
  const v = compact(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return { ok: false, message: "an IBAN starts with a country code and two check digits" };
  const len = IBAN_LENGTHS[v.slice(0, 2)];
  if (len && v.length !== len) return { ok: false, message: `an IBAN from ${v.slice(0, 2)} has ${len} characters` };
  const rearranged = v.slice(4) + v.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const n = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of n) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1 ? { ok: true, value: v } : { ok: false, message: "the check digits don't match" };
}

/** ISO 9362 SWIFT/BIC: 4 bank letters, 2 country letters, 2 location, optional 3 branch. */
export function checkBic(raw: string, expectedCountry?: string | null): CheckResult {
  const v = compact(raw);
  if (!/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v)) return { ok: false, message: "This SWIFT/BIC is not valid (8 or 11 characters: bank, country, location)." };
  if (expectedCountry && v.slice(4, 6) !== expectedCountry.toUpperCase()) {
    return { ok: false, message: `This SWIFT/BIC is for ${v.slice(4, 6)}, but the account is in ${expectedCountry.toUpperCase()}.` };
  }
  return { ok: true, value: v };
}

/** India's IFSC: 4 letters, a zero, then 6 letters or digits. */
export function checkIfsc(raw: string): CheckResult {
  const v = compact(raw);
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? { ok: true, value: v } : { ok: false, message: "An IFSC has 11 characters: 4 letters, a zero, then 6 letters or digits." };
}

/** US ABA routing number: 9 digits, weights 3-7-1. */
export function checkAba(raw: string): CheckResult {
  const v = compact(raw);
  if (!/^\d{9}$/.test(v)) return { ok: false, message: "An ABA routing number has 9 digits." };
  const d = [...v].map(Number);
  const s = 3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8]);
  return s % 10 === 0 ? { ok: true, value: v } : { ok: false, message: "This ABA routing number's check digit doesn't match." };
}

/** Routing schemes by country, for the form's "Routing code" label and validation. */
export const ROUTING_TYPES: Record<string, { type: string; label: string }> = {
  IN: { type: "IFSC", label: "IFSC" },
  US: { type: "ABA", label: "ABA routing number" },
  GB: { type: "SORT_CODE", label: "Sort code" },
  AU: { type: "BSB", label: "BSB" },
  CA: { type: "TRANSIT", label: "Transit and institution number" },
  ZA: { type: "BRANCH", label: "Branch code" },
};

/** Countries whose banks use IBANs (the form shows IBAN instead of account number first). */
export function usesIban(country: string): boolean {
  return country.toUpperCase() in IBAN_LENGTHS;
}

const ACCOUNT_NUMBER = /^[A-Z0-9]{4,34}$/;

/**
 * Normalise and check the identifying fields present in `values` (create or patch). Returns the cleaned
 * values and per-field messages; an empty `errors` means the server will accept the numbers.
 */
export function normaliseBankValues<T extends Partial<BankAccountCreate>>(values: T, country: string): { values: T; errors: Record<string, string> } {
  const out: Record<string, unknown> = { ...values };
  const errors: Record<string, string> = {};
  if (typeof out.account_number === "string") {
    const n = compact(out.account_number);
    if (!ACCOUNT_NUMBER.test(n)) errors.account_number = "An account number has 4 to 34 letters and digits.";
    out.account_number = n;
  }
  if (typeof out.iban === "string") {
    const r = checkIban(out.iban);
    if (r.ok) out.iban = r.value;
    else errors.iban = `This IBAN is not valid: ${r.message}`;
  }
  const expected = typeof out.iban === "string" && !errors.iban ? out.iban.slice(0, 2) : country;
  for (const field of ["swift_bic", "intermediary_swift"] as const) {
    if (typeof out[field] === "string") {
      const r = checkBic(out[field] as string, field === "swift_bic" ? expected : null);
      if (r.ok) out[field] = r.value;
      else errors[field] = r.message;
    }
  }
  if (typeof out.routing_code === "string") {
    const code = compact(out.routing_code);
    if (out.routing_type === "IFSC") {
      const r = checkIfsc(code);
      if (!r.ok) errors.routing_code = r.message;
    } else if (out.routing_type === "ABA") {
      const r = checkAba(code);
      if (!r.ok) errors.routing_code = r.message;
    }
    out.routing_code = code;
  }
  if (typeof out.ad_code === "string") out.ad_code = out.ad_code.replace(/\s+/g, "");
  return { values: out as T, errors };
}

/** The backend's `mask_tail`: all but the last 4 characters become dots; short values fully masked. */
export function maskTail(value: string | null | undefined, visible = 4): string | null {
  if (value === null || value === undefined) return null;
  const c = value.replace(/\s+/g, "");
  if (!c) return c;
  if (c.length <= visible + 2) return MASK.repeat(c.length);
  return MASK.repeat(4) + c.slice(-visible);
}

export function last4(value: string | null | undefined): string | null {
  if (!value) return null;
  const c = value.replace(/\s+/g, "");
  return c.length > 6 ? c.slice(-4) : null;
}

export const MASKED_FIELDS = ["account_number", "iban", "swift_bic", "routing_code", "intermediary_swift", "ad_code"] as const;

/** What a person without `bank:reveal` sees. */
export function maskAccount(row: BankAccount): BankAccount {
  const out = { ...row, masked: true };
  for (const f of MASKED_FIELDS) out[f] = maskTail(row[f]);
  return out;
}

/** The default account for a currency (what prints on proformas and invoices in that currency). */
export function defaultFor(accounts: readonly BankAccount[], currency: string): BankAccount | undefined {
  return accounts.find((a) => !a.archived_at && a.is_default && a.currency === currency.toUpperCase());
}

/** Currencies that have live accounts but no default (a warning on SET-04). */
export function currenciesWithoutDefault(accounts: readonly BankAccount[]): string[] {
  const live = accounts.filter((a) => !a.archived_at);
  const currencies = [...new Set(live.map((a) => a.currency))];
  return currencies.filter((c) => !live.some((a) => a.currency === c && a.is_default)).sort();
}

/** Apply a default change locally: the chosen account becomes default, the others of its currency don't. */
export function withDefault(accounts: readonly BankAccount[], id: string): BankAccount[] {
  const chosen = accounts.find((a) => a.id === id);
  if (!chosen) return [...accounts];
  return accounts.map((a) => (a.id === id ? { ...a, is_default: true } : a.currency === chosen.currency ? { ...a, is_default: false } : a));
}

/** One-line summary for pickers: "HDFC Bank · USD ••••4821". */
export function accountSummary(a: Pick<BankAccount, "bank_name" | "currency" | "account_last4" | "iban">): string {
  const tail = a.account_last4 ?? last4(a.iban);
  return `${a.bank_name} · ${a.currency}${tail ? ` ${MASK.repeat(4)}${tail}` : ""}`;
}

/** Client-side form check before sending (required fields + numbers), same messages as the server. */
export function validateBankAccountForm(v: Partial<BankAccountCreate>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!v.label?.trim()) errors.label = "Give the account a name you'll recognise.";
  if (!v.bank_name?.trim()) errors.bank_name = "Enter the bank's name.";
  if (!v.account_holder?.trim()) errors.account_holder = "Enter the account holder as the bank has it.";
  if (!v.currency) errors.currency = "Choose the account's currency.";
  if (!v.country) errors.country = "Choose the bank's country.";
  if (!v.account_number?.trim() && !v.iban?.trim()) errors.account_number = "Add the account number or the IBAN.";
  const n = normaliseBankValues(
    { ...v, account_number: v.account_number?.trim() || null, iban: v.iban?.trim() || null, swift_bic: v.swift_bic?.trim() || null, routing_code: v.routing_code?.trim() || null },
    v.country ?? "",
  );
  return { ...n.errors, ...errors };
}
