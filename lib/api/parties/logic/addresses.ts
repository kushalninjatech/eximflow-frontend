/**
 * Addresses (PTY-03c, PTY-05). Backend rules: one default per kind per party (setting a default clears the
 * other default of that kind); archiving the default clears its flag. Country-specific fields: postal code
 * shape and whether a region (state/province/emirate) is expected, and the order lines are printed in.
 */
import type { Address, AddressCreate, AddressKind } from "../types";

export const ADDRESS_KINDS: readonly AddressKind[] = ["registered", "billing", "shipping", "pickup", "other"];

interface CountryAddressFormat {
  postal?: RegExp;
  /** Example postal code shown as the placeholder. */
  postalExample?: string;
  /** Label key for the region field: state, province, emirate, county, prefecture. */
  region?: "state" | "province" | "emirate" | "county" | "prefecture" | "region";
  regionRequired?: boolean;
  /** Postal code before the city ("10115 Berlin") instead of after it ("Savannah, GA 31401"). */
  postalFirst?: boolean;
  /** No postal codes in general use (AE, KE outside Nairobi, HK…). */
  noPostal?: boolean;
}

/** Shapes for common countries; any other country takes free text (global from day 1: nothing assumes a country). */
export const ADDRESS_FORMATS: Record<string, CountryAddressFormat> = {
  DE: { postal: /^\d{5}$/, postalExample: "20457", postalFirst: true },
  FR: { postal: /^\d{5}$/, postalExample: "69002", postalFirst: true },
  NL: { postal: /^\d{4} ?[A-Z]{2}$/, postalExample: "3011 AA", postalFirst: true },
  IT: { postal: /^\d{5}$/, postalExample: "20121", postalFirst: true, region: "province" },
  ES: { postal: /^\d{5}$/, postalExample: "08001", postalFirst: true, region: "province" },
  BE: { postal: /^\d{4}$/, postalExample: "2000", postalFirst: true },
  PL: { postal: /^\d{2}-\d{3}$/, postalExample: "00-001", postalFirst: true },
  GB: { postal: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/, postalExample: "EC1A 1BB", region: "county" },
  US: { postal: /^\d{5}(?:-\d{4})?$/, postalExample: "31401", region: "state", regionRequired: true },
  CA: { postal: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/, postalExample: "M5V 2T6", region: "province", regionRequired: true },
  BR: { postal: /^\d{5}-?\d{3}$/, postalExample: "01310-100", region: "state", regionRequired: true },
  MX: { postal: /^\d{5}$/, postalExample: "06600", region: "state" },
  IN: { postal: /^\d{6}$/, postalExample: "400001", region: "state", regionRequired: true },
  CN: { postal: /^\d{6}$/, postalExample: "200120", region: "province" },
  JP: { postal: /^\d{3}-?\d{4}$/, postalExample: "100-0001", region: "prefecture", postalFirst: true },
  KR: { postal: /^\d{5}$/, postalExample: "48058" },
  VN: { postal: /^\d{6}$/, postalExample: "700000", region: "province" },
  TH: { postal: /^\d{5}$/, postalExample: "10110", region: "province" },
  ID: { postal: /^\d{5}$/, postalExample: "10110", region: "province" },
  AU: { postal: /^\d{4}$/, postalExample: "2000", region: "state", regionRequired: true },
  ZA: { postal: /^\d{4}$/, postalExample: "8001", region: "province" },
  KE: { postal: /^\d{5}$/, postalExample: "00100", region: "county" },
  NG: { postal: /^\d{6}$/, postalExample: "100001", region: "state" },
  EG: { postal: /^\d{5}$/, postalExample: "11511", region: "region" },
  MA: { postal: /^\d{5}$/, postalExample: "20000", region: "region" },
  AE: { noPostal: true, region: "emirate", regionRequired: true },
  SA: { postal: /^\d{5}(?:-\d{4})?$/, postalExample: "11564", region: "region" },
  BD: { postal: /^\d{4}$/, postalExample: "1212", region: "region" },
};

export function addressFormat(country: string): CountryAddressFormat {
  return ADDRESS_FORMATS[country.toUpperCase()] ?? {};
}

export type AddressIssueCode = "line1_required" | "city_required" | "country_required" | "postal_invalid" | "region_required";
export interface AddressIssue {
  field: "line1" | "city" | "country" | "postal_code" | "region";
  code: AddressIssueCode;
  params?: Record<string, string>;
}

export function normalizePostalCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, " ");
}

/** Validate an address form; postal code and region checks follow the address's own country. */
export function validateAddress(input: Partial<AddressCreate>): { value: AddressCreate; issues: AddressIssue[] } {
  const issues: AddressIssue[] = [];
  const country = (input.country ?? "").toUpperCase();
  const fmt = addressFormat(country);
  const value: AddressCreate = {
    kind: input.kind ?? "registered",
    line1: (input.line1 ?? "").trim(),
    line2: input.line2?.trim() || null,
    city: (input.city ?? "").trim(),
    region: input.region?.trim() || null,
    postal_code: input.postal_code ? normalizePostalCode(input.postal_code) : null,
    country,
    is_default: input.is_default ?? false,
  };
  if (!value.line1) issues.push({ field: "line1", code: "line1_required" });
  if (!value.city) issues.push({ field: "city", code: "city_required" });
  if (!/^[A-Z]{2}$/.test(country)) issues.push({ field: "country", code: "country_required" });
  if (value.postal_code && fmt.postal && !fmt.postal.test(value.postal_code)) issues.push({ field: "postal_code", code: "postal_invalid", params: { example: fmt.postalExample ?? "" } });
  if (fmt.regionRequired && !value.region) issues.push({ field: "region", code: "region_required", params: { region: fmt.region ?? "region" } });
  return { value, issues };
}

export const ADDRESS_ISSUE_TEXT: Record<AddressIssueCode, string> = {
  line1_required: "Enter the street address.",
  city_required: "Enter the city.",
  country_required: "Choose the country.",
  postal_invalid: "This postal code doesn't look right for the country.",
  region_required: "Choose the state, province or region.",
};

/** Lines as printed on documents, in the country's order. Country name is left to the caller (localised). */
export function addressLines(a: Pick<Address, "line1" | "line2" | "city" | "region" | "postal_code" | "country">): string[] {
  const fmt = addressFormat(a.country);
  const cityLine = fmt.postalFirst
    ? [a.postal_code, a.city].filter(Boolean).join(" ")
    : [a.city, [a.region, a.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const lines = [a.line1, a.line2 ?? "", cityLine];
  if (fmt.postalFirst && a.region) lines.push(a.region);
  return lines.filter((l) => l && l.trim());
}

/** One default per kind: the list after `id` became the default of its kind. */
export function withDefault<T extends Pick<Address, "id" | "kind" | "is_default">>(addresses: readonly T[], id: string): T[] {
  const target = addresses.find((a) => a.id === id);
  if (!target) return [...addresses];
  return addresses.map((a) => (a.kind === target.kind ? { ...a, is_default: a.id === id } : a));
}

/** The default address of a kind, else the first of that kind, else null (documents fall back the same way). */
export function defaultAddress<T extends Pick<Address, "kind" | "is_default">>(addresses: readonly T[], kind: AddressKind): T | null {
  const ofKind = addresses.filter((a) => a.kind === kind);
  return ofKind.find((a) => a.is_default) ?? ofKind[0] ?? null;
}

/** Group by kind in the canonical order, defaults first. */
export function groupAddresses<T extends Pick<Address, "kind" | "is_default">>(addresses: readonly T[]): { kind: AddressKind; items: T[] }[] {
  return ADDRESS_KINDS.map((kind) => ({
    kind,
    items: addresses.filter((a) => a.kind === kind).sort((a, b) => Number(b.is_default) - Number(a.is_default)),
  })).filter((g) => g.items.length > 0);
}
