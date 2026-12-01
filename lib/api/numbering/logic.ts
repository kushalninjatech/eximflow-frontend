/**
 * Numbering series (SET-09): reference templates like `PI/{fy}/{seq:3}`, mirrored from the backend's pure
 * logic (`app/core/numbering.py`): tokens `{seq:N}` (required, once, width 1–9), `{fy}` "26-27", `{fyyyy}`
 * "2026-27", `{yyyy}`, `{yy}`; resets never / every calendar year / every fiscal year.
 */
import type { Schema } from "@/lib/api/core/typed";

export type NumberingSeries = Schema<"NumberingSeriesRead">;
export type NumberingSeriesWrite = Schema<"NumberingSeriesWrite">;
export type NumberingReset = Schema<"NumberingReset">;
export type NumberPreview = Schema<"NumberPreview">;

const TOKEN = /\{([a-z]+)(?::(\d{1,2}))?\}/g;
const KNOWN = new Set(["seq", "fy", "fyyyy", "yyyy", "yy"]);

export const RESET_LABELS: Record<NumberingReset, string> = { never: "Never", calendar_year: "Every calendar year", fiscal_year: "Every financial year" };

/** The series every workspace gets, with the record each numbers (backend `DEFAULT_SERIES`). */
export const DEFAULT_SERIES: Record<string, { template: string; reset: NumberingReset; label: string }> = {
  shipment: { template: "EXP-{seq:4}", reset: "never", label: "Export shipments" },
  import_shipment: { template: "IMP-{seq:4}", reset: "never", label: "Import shipments" },
  rfq: { template: "RFQ-{seq:4}", reset: "never", label: "Enquiries" },
  quotation: { template: "QT-{yy}-{seq:3}", reset: "calendar_year", label: "Quotations" },
  proforma: { template: "PI/{fy}/{seq:3}", reset: "fiscal_year", label: "Proforma invoices" },
  sales_order: { template: "SO/{fy}/{seq:4}", reset: "fiscal_year", label: "Sales orders" },
  purchase_order: { template: "PO/{fy}/{seq:4}", reset: "fiscal_year", label: "Purchase orders" },
  invoice: { template: "INV/{fy}/{seq:4}", reset: "fiscal_year", label: "Commercial invoices" },
  credit_note: { template: "CN/{fy}/{seq:4}", reset: "fiscal_year", label: "Credit notes" },
  debit_note: { template: "DN/{fy}/{seq:4}", reset: "fiscal_year", label: "Debit notes" },
  packing_list: { template: "PL/{fy}/{seq:4}", reset: "fiscal_year", label: "Packing lists" },
  shipping_instructions: { template: "SI/{fy}/{seq:4}", reset: "fiscal_year", label: "Shipping instructions" },
  vgm_declaration: { template: "VGM/{fy}/{seq:4}", reset: "fiscal_year", label: "VGM declarations" },
  coo_application: { template: "COO/{fy}/{seq:4}", reset: "fiscal_year", label: "Certificate of origin applications" },
  dg_declaration: { template: "DGD/{fy}/{seq:4}", reset: "fiscal_year", label: "Dangerous goods declarations" },
  insurance_declaration: { template: "INS/{fy}/{seq:4}", reset: "fiscal_year", label: "Insurance declarations" },
  lc_presentation: { template: "LCP/{fy}/{seq:4}", reset: "fiscal_year", label: "LC presentations" },
  bill_of_exchange: { template: "BOE/{fy}/{seq:4}", reset: "fiscal_year", label: "Bills of exchange" },
  bank_submission: { template: "BS/{fy}/{seq:4}", reset: "fiscal_year", label: "Bank submissions" },
  price_list: { template: "PRL-{seq:4}", reset: "never", label: "Price lists" },
};

export function seriesLabel(key: string): string {
  return DEFAULT_SERIES[key]?.label ?? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** Null when the template is valid; else the server's message. */
export function templateError(template: string): string | null {
  if (template.length < 6) return "A template needs at least 6 characters, like EXP-{seq:4}.";
  if (template.length > 80) return "Keep the template under 80 characters.";
  const tokens = [...template.matchAll(TOKEN)].map((m) => ({ name: m[1], width: m[2] }));
  const unknown = [...new Set(tokens.map((t) => t.name).filter((n) => !KNOWN.has(n)))].sort();
  if (unknown.length) return `Unknown placeholder(s): ${unknown.join(", ")}.`;
  const seqs = tokens.filter((t) => t.name === "seq");
  if (seqs.length !== 1) return "The template needs exactly one {seq:N} placeholder.";
  const w = Number(seqs[0].width);
  if (!seqs[0].width || w < 1 || w > 9) return "Give the sequence a width from 1 to 9, like {seq:4}.";
  if (/[{}]/.test(template.replace(TOKEN, ""))) return "Braces are only allowed around placeholders.";
  return null;
}

function fyStart(d: Date, startMonth: number): number {
  return d.getUTCMonth() + 1 >= startMonth ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
}

const two = (n: number) => String(n % 100).padStart(2, "0");

/** The current period label for a reset rule (backend `period_label`). */
export function periodLabel(reset: NumberingReset, today: Date, startMonth: number): string | null {
  if (reset === "never") return null;
  if (reset === "calendar_year") return String(today.getUTCFullYear());
  const s = fyStart(today, startMonth);
  return startMonth === 1 ? String(s) : `${two(s)}-${two(s + 1)}`;
}

/** Render a number (backend `render`). */
export function renderNumber(template: string, seq: number, today: Date, startMonth: number): string {
  const fy = fyStart(today, startMonth);
  const values: Record<string, string> = {
    fy: startMonth === 1 ? String(fy) : `${two(fy)}-${two(fy + 1)}`,
    fyyyy: startMonth === 1 ? String(fy) : `${fy}-${two(fy + 1)}`,
    yyyy: String(today.getUTCFullYear()),
    yy: two(today.getUTCFullYear()),
  };
  return template.replace(TOKEN, (_, name: string, width?: string) => (name === "seq" ? String(seq).padStart(Number(width || 1), "0") : values[name] ?? ""));
}

/** What the next number will be: a new period restarts at 1 (backend `preview`). */
export function previewNext(series: Pick<NumberingSeries, "template" | "reset" | "next_value" | "period_label">, today: Date, startMonth: number): string {
  const label = periodLabel(series.reset, today, startMonth);
  const seq = label !== series.period_label ? 1 : series.next_value;
  return renderNumber(series.template, seq, today, startMonth);
}

/** A few numbers in a row for the live preview: next, next+1, and the first of the next period if it resets. */
export function previewSamples(template: string, reset: NumberingReset, nextValue: number, today: Date, startMonth: number): string[] {
  const out = [renderNumber(template, nextValue, today, startMonth), renderNumber(template, nextValue + 1, today, startMonth)];
  if (reset !== "never") {
    const nextPeriod = new Date(today);
    if (reset === "calendar_year") nextPeriod.setUTCFullYear(today.getUTCFullYear() + 1, 0, 1);
    else nextPeriod.setUTCFullYear(fyStart(today, startMonth) + 1, startMonth - 1, 1);
    out.push(renderNumber(template, 1, nextPeriod, startMonth));
  }
  return out;
}

/** A warning (not an error: the server allows it) when lowering the next number could repeat issued numbers. */
export function lowersSequence(series: Pick<NumberingSeries, "next_value">, nextValue: number | null | undefined): string | null {
  if (nextValue == null || nextValue >= series.next_value) return null;
  return `Numbers ${nextValue} to ${series.next_value - 1} may already be in use. Lowering the counter can create duplicate references.`;
}

/** A sequence that has outgrown its width ("{seq:3}" at 1000) still works but breaks alignment. */
export function overflowsWidth(template: string, nextValue: number): boolean {
  const m = /\{seq:(\d)\}/.exec(template);
  return !!m && String(nextValue).length > Number(m[1]);
}
