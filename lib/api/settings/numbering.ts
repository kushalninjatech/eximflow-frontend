import type { NumberingSeries, YearFormat } from "./types";

/**
 * Year token for a series, e.g. "26", "2026", or the financial year "26-27".
 * The financial year follows the tenant's country pack (`fiscal_year_start_month`):
 * a January start reads as the calendar year.
 */
export function yearToken(format: YearFormat, date: Date, fiscalStartMonth = 1): string {
  const y = date.getUTCFullYear();
  if (format === "none") return "";
  if (format === "yy") return String(y).slice(-2);
  if (format === "yyyy") return String(y);
  if (fiscalStartMonth <= 1) return String(y);
  const start = date.getUTCMonth() + 1 >= fiscalStartMonth ? y : y - 1;
  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}

/** The next number a series will issue, e.g. "PI/26-27/089". */
export function previewNumber(
  s: Pick<NumberingSeries, "prefix" | "year_format" | "separator" | "padding" | "next_number">,
  date = new Date(),
  fiscalStartMonth = 1,
): string {
  const seq = String(Math.max(0, Math.trunc(s.next_number))).padStart(Math.max(1, s.padding), "0");
  return [s.prefix.trim(), yearToken(s.year_format, date, fiscalStartMonth), seq].filter(Boolean).join(s.separator);
}

export const YEAR_FORMATS: { key: YearFormat; label: string }[] = [
  { key: "none", label: "No year" },
  { key: "yy", label: "Year (26)" },
  { key: "yyyy", label: "Year (2026)" },
  { key: "fy", label: "Financial year" },
];
