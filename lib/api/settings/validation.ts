import { z } from "zod";
import type { CountryPack, RoleKey } from "./types";

/** Flatten a zod error into `{ field: message }` (first message per field). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

const LOCODE = /^[A-Z]{2}[A-Z2-9]{3}$/;

/** Split "INMAA, innsa INMUN" into normalised UN/LOCODEs. */
export function parsePorts(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
}

/**
 * Company details. Tax ids come from the selected country's pack, never hard-coded:
 * each pack field contributes its own label, pattern and required flag.
 */
export function companySchema(pack: CountryPack | undefined) {
  const taxShape: Record<string, z.ZodType<string>> = {};
  for (const f of pack?.tax_ids ?? []) {
    const re = new RegExp(f.pattern);
    const base = z.string().trim().toUpperCase();
    taxShape[f.key] = f.required
      ? base.min(1, `Enter your ${f.label}`).regex(re, `${f.label} should look like ${f.placeholder}`)
      : base.refine((v) => v === "" || re.test(v), `${f.label} should look like ${f.placeholder}`);
  }
  return z.object({
    legal_name: z.string().trim().min(2, "Enter the legal name as registered"),
    trading_name: z.string().trim().max(80, "Keep the trading name under 80 characters"),
    country: z.string().min(2, "Pick a country"),
    tax_ids: z.object(taxShape),
    address: z.string().trim().min(5, "Enter the registered address"),
    main_ports: z
      .string()
      .transform(parsePorts)
      .pipe(z.array(z.string().regex(LOCODE, "Use 5-letter UN/LOCODEs, e.g. INNSA")).max(8, "Up to 8 ports")),
  });
}

export type CompanyForm = z.input<ReturnType<typeof companySchema>>;

export const inviteSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  name: z.string().trim().max(80).optional(),
  role: z.enum(["owner", "admin", "ops", "docs", "finance", "viewer"] satisfies RoleKey[]),
});

/** Decimal money string, max 2 decimals. Empty = no limit. */
export const limitAmountSchema = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v.replace(/,/g, "")), "Enter an amount like 25000 or 25000.50");

export const seriesSchema = z
  .object({
    prefix: z.string().trim().regex(/^[A-Z0-9]{1,8}$/i, "Prefix needs 1–8 letters or digits"),
    padding: z.coerce.number().int("Digits must be a whole number").min(1, "Use at least 1 digit").max(8, "Use at most 8 digits"),
    next_number: z.coerce.number().int("Next number must be a whole number").min(1, "Next number starts at 1 or above"),
    last_used: z.number(),
  })
  .refine((s) => s.next_number > s.last_used, { path: ["next_number"], message: "Next number must be above the last number issued" });

/** Normalise "25,000.5" → "25000.50" (decimal string; never a float round-trip). */
export function normaliseAmount(raw: string): string {
  const clean = raw.replace(/,/g, "").trim();
  const [whole, frac = ""] = clean.split(".");
  return `${whole.replace(/^0+(?=\d)/, "")}.${frac.padEnd(2, "0").slice(0, 2)}`;
}
