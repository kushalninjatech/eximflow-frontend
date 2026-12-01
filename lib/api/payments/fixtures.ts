// Synthetic demo data only (CLAUDE.md rule 5). Dates are relative to now.
import type { Money } from "@/lib/api/core/types";
import { DAY, fromNow } from "@/lib/api/core/mock";
import type { CollectionStatus, CountryPackCopy, IncentiveProgram, PaymentReminder, PaymentTerms, RealisationRow } from "./types";

export const REPORTING_CURRENCY = "USD";

/** India pack copy. Every India-specific name on the Payments screen comes from here. */
export const IN_PACK: CountryPackCopy = {
  code: "IN",
  name: "India",
  bank_advice: "FIRA",
  certificate: "e-BRC",
  authority: "DGFT",
  stages: [
    { key: "paid", label: "Paid", description: "Payment" },
    { key: "bank_advice", label: "FIRA", description: "FIRA from bank" },
    { key: "certificate_filed", label: "e-BRC filed", description: "e-BRC filed" },
    { key: "certificate_issued", label: "e-BRC issued", description: "e-BRC issued by DGFT" },
  ],
  incentives_note: "Claims and amendment requests are drafted for you. Nothing is filed with ICEGATE or DGFT until you approve it.",
  realisation_window_days: 270,
};

const usd = (amount: string): Money => ({ amount, currency: "USD" });
const eur = (amount: string): Money => ({ amount, currency: "EUR" });

export interface InvoiceSeed {
  id: string;
  number: string;
  buyer: string;
  shipment_ref: string;
  terms: PaymentTerms;
  amount: Money;
  /** Converted figure from the data, only for non-reporting currencies. */
  converted?: { amount: Money; rate: string };
  due_in_days: number;
  issued_days_ago: number;
  collection?: { status: CollectionStatus; promised_in_days?: number; reminded_days_ago?: number };
}

const EUR_RATE = "1.0850";

export const INVOICE_SEEDS: InvoiceSeed[] = [
  // overdue
  { id: "inv-0371", number: "INV/26-27/0371", buyer: "Rhein Chemie Handels GmbH", shipment_ref: "EXP-0352", terms: "DA 60", amount: usd("84600.0000"), due_in_days: -26, issued_days_ago: 86 },
  { id: "inv-0391", number: "INV/26-27/0391", buyer: "Red Sea Trading Est.", shipment_ref: "EXP-0391", terms: "CAD", amount: usd("33400.0000"), due_in_days: -9, issued_days_ago: 24, collection: { status: "promised", promised_in_days: 2 } },
  { id: "inv-0355", number: "INV/26-27/0355", buyer: "Casa Nova Revestimentos", shipment_ref: "EXP-0344", terms: "DA 45", amount: usd("68300.0000"), due_in_days: -44, issued_days_ago: 89, collection: { status: "reminded", reminded_days_ago: 12 } },
  // not due
  { id: "inv-0377", number: "INV/26-27/0377", buyer: "Busan Textile Co.", shipment_ref: "EXP-0409", terms: "DA 30", amount: usd("71800.0000"), due_in_days: 8, issued_days_ago: 22 },
  { id: "inv-0386", number: "INV/26-27/0386", buyer: "Al Noor Foodstuff LLC", shipment_ref: "EXP-0402", terms: "CAD", amount: usd("62400.0000"), due_in_days: 5, issued_days_ago: 10, collection: { status: "reminded", reminded_days_ago: 1 } },
  { id: "inv-0399", number: "INV/26-27/0399", buyer: "Red Sea Trading Est.", shipment_ref: "EXP-0399", terms: "CAD", amount: usd("41600.0000"), due_in_days: 6, issued_days_ago: 9, collection: { status: "disputed" } },
  { id: "inv-0398", number: "INV/26-27/0398", buyer: "Al Noor Foodstuff LLC", shipment_ref: "EXP-0398", terms: "CAD", amount: usd("58900.0000"), due_in_days: 12, issued_days_ago: 3 },
  { id: "inv-0394", number: "INV/26-27/0394", buyer: "Busan Textile Co.", shipment_ref: "EXP-0394", terms: "DA 30", amount: usd("69450.0000"), due_in_days: 15, issued_days_ago: 15 },
  { id: "inv-0409", number: "INV/26-27/0409", buyer: "Savannah Auto Parts Inc.", shipment_ref: "EXP-0421", terms: "DA 30", amount: usd("40960.0000"), due_in_days: 23, issued_days_ago: 7 },
  { id: "inv-0395", number: "INV/26-27/0395", buyer: "Savannah Auto Parts Inc.", shipment_ref: "EXP-0397", terms: "DA 30", amount: usd("88300.0000"), due_in_days: 27, issued_days_ago: 3 },
  { id: "inv-0406", number: "INV/26-27/0406", buyer: "Busan Textile Co.", shipment_ref: "EXP-0406", terms: "DA 30", amount: usd("84200.0000"), due_in_days: 29, issued_days_ago: 1 },
  { id: "inv-0388", number: "INV/26-27/0388", buyer: "Scheldt Chemicals NV", shipment_ref: "EXP-0391", terms: "DA 60", amount: eur("72000.0000"), converted: { amount: usd("78120.0000"), rate: EUR_RATE }, due_in_days: 36, issued_days_ago: 24 },
  { id: "inv-0400", number: "INV/26-27/0400", buyer: "Casa Nova Revestimentos", shipment_ref: "EXP-0400", terms: "DA 45", amount: usd("93800.0000"), due_in_days: 38, issued_days_ago: 7, collection: { status: "on_hold" } },
  { id: "inv-0390", number: "INV/26-27/0390", buyer: "Hanseatic Pharma Trading", shipment_ref: "EXP-0415", terms: "DA 60", amount: eur("88500.0000"), converted: { amount: usd("96022.5000"), rate: EUR_RATE }, due_in_days: 40, issued_days_ago: 20 },
  { id: "inv-0362", number: "INV/26-27/0362", buyer: "Veldhuis Pharma BV", shipment_ref: "EXP-0362", terms: "DA 60", amount: usd("91000.0000"), due_in_days: 44, issued_days_ago: 16 },
  { id: "inv-0393", number: "INV/26-27/0393", buyer: "Rhein Chemie Handels GmbH", shipment_ref: "EXP-0393", terms: "DA 60", amount: usd("160000.0000"), due_in_days: 47, issued_days_ago: 13 },
  { id: "inv-0402", number: "INV/26-27/0402", buyer: "Casa Nova Revestimentos", shipment_ref: "EXP-0402", terms: "DA 45", amount: usd("46100.0000"), due_in_days: 51, issued_days_ago: 1 },
  { id: "inv-0403", number: "INV/26-27/0403", buyer: "Scheldt Chemicals NV", shipment_ref: "EXP-0403", terms: "DA 60", amount: eur("95000.0000"), converted: { amount: usd("103075.0000"), rate: EUR_RATE }, due_in_days: 52, issued_days_ago: 8 },
  { id: "inv-0396", number: "INV/26-27/0396", buyer: "Veldhuis Pharma BV", shipment_ref: "EXP-0396", terms: "DA 60", amount: usd("104750.0000"), due_in_days: 55, issued_days_ago: 5 },
  { id: "inv-0407", number: "INV/26-27/0407", buyer: "Hanseatic Pharma Trading", shipment_ref: "EXP-0407", terms: "DA 60", amount: eur("80000.0000"), converted: { amount: usd("86800.0000"), rate: EUR_RATE }, due_in_days: 57, issued_days_ago: 3 },
  { id: "inv-0384", number: "INV/26-27/0384", buyer: "Rhein Chemie Handels GmbH", shipment_ref: "EXP-0418", terms: "DA 60", amount: usd("102400.0000"), due_in_days: 58, issued_days_ago: 2 },
  { id: "inv-0404", number: "INV/26-27/0404", buyer: "Rhein Chemie Handels GmbH", shipment_ref: "EXP-0404", terms: "DA 60", amount: usd("171600.0000"), due_in_days: 59, issued_days_ago: 1 },
];

export const BUYER_PATTERNS: Record<string, string> = {
  "Rhein Chemie Handels GmbH": "Usually pays 4 days late",
  "Casa Nova Revestimentos": "Usually pays 12 days late",
  "Busan Textile Co.": "Usually pays on time",
  "Veldhuis Pharma BV": "Usually pays 2 days early",
};

export function remindersFixture(): PaymentReminder[] {
  return [
    {
      id: "rem-0371",
      approval_id: "apr-rem-0371",
      invoice_id: "inv-0371",
      to: "Rhein Chemie · Jonas Albrecht",
      channel: "email",
      why: "INV 0371 · 26 days late · they usually pay 4 days late, so this is unusual",
      body: "Dear Jonas,\nA quick note that invoice INV/26-27/0371 for $84,600 (EXP-0352) fell due on 5 November. Could you share the expected payment date? The statement of account is attached.\nBest regards, Priya",
      status: "ready",
      drafted_at: fromNow(-2 * DAY),
    },
    {
      id: "rem-0391",
      approval_id: "apr-rem-0391",
      invoice_id: "inv-0391",
      to: "Red Sea Trading · Faisal",
      channel: "whatsapp",
      why: "INV 0391 · documents released by bank on 24 Nov",
      body: "Salam Faisal, documents for EXP-0391 were released to you on 24 Nov. Payment of $33,400 is now 9 days late. Please confirm the transfer date. Shukran.",
      status: "ready",
      drafted_at: fromNow(-2 * DAY),
    },
    {
      id: "rem-0355",
      approval_id: "apr-rem-0355",
      invoice_id: "inv-0355",
      to: "Casa Nova · Financeiro",
      channel: "email",
      why: "INV 0355 · 44 days late · second reminder, firmer tone",
      body: "Dear team,\nThis is our second reminder for INV/26-27/0355 ($68,300), due 18 October. Please arrange payment this week or let us know of any dispute so we can resolve it.\nRegards, Priya",
      status: "ready",
      drafted_at: fromNow(-2 * DAY),
    },
  ];
}

export function realisationFixture(): RealisationRow[] {
  return [
    { id: "rl-0340", invoice_id: "inv-0340", invoice_number: "INV/26-27/0340", buyer: "Busan Textile Co.", received: usd("68200.0000"), completed: 4, next: { text: "e-BRC issued 28 Nov", tone: "ok" }, can_file: false },
    { id: "rl-0348", invoice_id: "inv-0348", invoice_number: "INV/26-27/0348", buyer: "Savannah Auto Parts Inc.", received: usd("38900.0000"), completed: 3, next: { text: "Waiting on DGFT · day 3", tone: "neutral" }, can_file: false },
    {
      id: "rl-0365", invoice_id: "inv-0365", invoice_number: "INV/26-27/0365", buyer: "Veldhuis Pharma BV", received: usd("91000.0000"), completed: 2, next: { text: "Ready to file", tone: "info" }, can_file: true, file_by: fromNow(6 * DAY),
      filing_draft: [
        { field: "Shipping bill", value: "SB 8812044 · 12 Sep" },
        { field: "FIRA", value: "FIRA/HDFC/26/118204 · 24 Nov" },
        { field: "Realised", value: "$91,000.00 · in full" },
        { field: "Purpose code", value: "P0102 · export of goods" },
      ],
    },
    {
      id: "rl-0360", invoice_id: "inv-0360", invoice_number: "INV/26-27/0360", buyer: "Al Noor Foodstuff LLC", received: usd("56255.0000"), completed: 2, next: { text: "Short $45 · bank charges, confirm", tone: "warn" }, can_file: true, file_by: fromNow(3 * DAY),
      shortfall: usd("45.0000"),
      filing_draft: [
        { field: "Shipping bill", value: "SB 8790316 · 2 Sep" },
        { field: "FIRA", value: "FIRA/ICICI/26/77120 · 26 Nov" },
        { field: "Realised", value: "$56,255.00 of $56,300.00" },
        { field: "Shortfall", value: "$45.00 · foreign bank charges" },
        { field: "Purpose code", value: "P0102 · export of goods" },
      ],
    },
    {
      id: "rl-0357", invoice_id: "inv-0357", invoice_number: "INV/26-27/0357", buyer: "Hanseatic Pharma Trading", received: eur("61400.0000"), completed: 2, next: { text: "Ready to file", tone: "info" }, can_file: true, file_by: fromNow(9 * DAY),
      filing_draft: [
        { field: "Shipping bill", value: "SB 8801771 · 6 Sep" },
        { field: "FIRA", value: "FIRA/SBI/26/40518 · 27 Nov" },
        { field: "Realised", value: "€61,400.00 · in full" },
        { field: "Purpose code", value: "P0102 · export of goods" },
      ],
    },
    { id: "rl-0352", invoice_id: "inv-0352", invoice_number: "INV/26-27/0352", buyer: "Scheldt Chemicals NV", received: usd("79500.0000"), completed: 1, next: { text: "FIRA expected from bank by 11:00", tone: "neutral" }, can_file: false, file_by: fromNow(16 * DAY) },
  ];
}

export function incentivesFixture(): IncentiveProgram[] {
  return [
    {
      key: "rodtep",
      name: "RoDTEP",
      due: { amount: "210000.0000", currency: "INR" },
      how: "Credited as e-scrips to your ICEGATE ledger",
      done: { count: 7, label: "credited" },
      pending: { count: 2, label: "pending" },
      issues: { count: 0, label: "" },
      note: "Two shipping bills missed the RoDTEP declaration. Amendment requests are drafted for your CHA.",
      approval_id: "apr-inc-rodtep",
    },
    {
      key: "drawback",
      name: "Duty drawback",
      due: { amount: "140000.0000", currency: "INR" },
      how: "Paid by customs to your bank, per shipping bill",
      done: { count: 9, label: "paid" },
      pending: { count: 1, label: "in queue" },
      issues: { count: 1, label: "query" },
      note: "Query on SB 8841207: a bank account mismatch. Traced to the old AD code; the fix is drafted.",
      evidence: { source_label: "Customs query · SB 8841207", quote: "Bank a/c details do not match AD code registered" },
      approval_id: "apr-inc-drawback",
    },
    {
      key: "igst",
      name: "IGST refund",
      due: { amount: "70000.0000", currency: "INR" },
      how: "Refund on GST paid exports, matched to GSTR-1",
      done: { count: 2, label: "refunded" },
      pending: { count: 0, label: "" },
      issues: { count: 1, label: "stuck" },
      note: "Invoice value differs from the shipping bill by ₹1,240. Cause found: freight was added after filing.",
      approval_id: "apr-inc-igst",
    },
  ];
}
