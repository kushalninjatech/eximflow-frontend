/**
 * The sales chain and its conversions: enquiry → quotation (draft from the enquiry) → sales order
 * (accept) → proforma invoice (issue) → supplier POs and shipments. Pure helpers that tell a record
 * page what came before and what comes next, and what the next step is.
 */
import type { Quotation, QuotationRevision, Requirement, SalesOrder } from "./types";

export type ChainKind = "requirement" | "quotation" | "sales_order" | "proforma" | "purchase_order" | "shipment";

export interface ChainLink {
  kind: ChainKind;
  id: string | null;
  ref: string;
  status: string | null;
  /** The route of the record in the app (Sell routes from the inventory). */
  href: string | null;
  current: boolean;
}

export const SALES_ROUTES = {
  pipeline: "/sales",
  enquiries: "/sales/enquiries",
  enquiry: (id: string) => `/sales/enquiries/${id}`,
  quotations: "/sales/quotations",
  quotation: (id: string) => `/sales/quotations/${id}`,
  costing: (id: string) => `/sales/quotations/${id}/costing`,
  quotationPreview: (id: string) => `/sales/quotations/${id}/preview`,
  orders: "/sales/orders",
  order: (id: string) => `/sales/orders/${id}`,
  orderTab: (id: string, tab: "lines" | "documents" | "purchasing" | "shipments" | "payments" | "history") => `/sales/orders/${id}/${tab}`,
  proforma: (id: string) => `/sales/orders/${id}/proforma`,
} as const;

/** The latest live revision of a quotation chain (not superseded). */
export function latestRevision(revisions: readonly QuotationRevision[]): QuotationRevision | null {
  const live = revisions.filter((r) => r.status !== "superseded");
  const pool = live.length ? live : revisions;
  return pool.reduce<QuotationRevision | null>((best, r) => (!best || r.revision > best.revision ? r : best), null);
}

/**
 * The chain around a record, oldest first. Pass what the page has loaded; missing links are left
 * out (a quotation without an enquiry starts at the quotation).
 */
export function salesChain(parts: { requirement?: Pick<Requirement, "id" | "ref" | "status"> | null; quotation?: Pick<Quotation, "id" | "ref" | "revision" | "status"> | null; salesOrder?: Pick<SalesOrder, "id" | "ref" | "status" | "pi_number" | "purchase_orders"> | null; shipments?: { id: string; ref: string; status: string }[]; current: ChainKind }): ChainLink[] {
  const out: ChainLink[] = [];
  const { requirement: r, quotation: q, salesOrder: so } = parts;
  if (r) out.push({ kind: "requirement", id: r.id, ref: r.ref, status: r.status, href: SALES_ROUTES.enquiry(r.id), current: parts.current === "requirement" });
  if (q) out.push({ kind: "quotation", id: q.id, ref: q.revision > 1 ? `${q.ref} r${q.revision}` : q.ref, status: q.status, href: SALES_ROUTES.quotation(q.id), current: parts.current === "quotation" });
  if (so) {
    out.push({ kind: "sales_order", id: so.id, ref: so.ref, status: so.status, href: SALES_ROUTES.order(so.id), current: parts.current === "sales_order" });
    if (so.pi_number) out.push({ kind: "proforma", id: so.id, ref: so.pi_number, status: null, href: SALES_ROUTES.proforma(so.id), current: parts.current === "proforma" });
    for (const po of so.purchase_orders) out.push({ kind: "purchase_order", id: po.id, ref: po.ref, status: po.status, href: `/purchasing/orders/${po.id}`, current: false });
  }
  for (const s of parts.shipments ?? []) out.push({ kind: "shipment", id: s.id, ref: s.ref, status: s.status, href: `/shipments/${s.id}`, current: false });
  return out;
}

export type NextStep =
  | { kind: "analyse"; label: string }
  | { kind: "draft_quotation"; label: string }
  | { kind: "send_quotation"; label: string }
  | { kind: "request_margin_approval"; label: string }
  | { kind: "follow_up"; label: string }
  | { kind: "convert"; label: string }
  | { kind: "revise"; label: string }
  | { kind: "issue_pi"; label: string }
  | { kind: "confirm"; label: string }
  | { kind: "create_purchase_orders"; label: string }
  | { kind: "create_shipment"; label: string }
  | { kind: "close"; label: string }
  | { kind: "none"; label: string };

/** The header's primary action (plan §5.2: "the next step"), verb-first and naming the outcome. */
export function nextStep(record: { kind: "requirement"; r: Pick<Requirement, "status" | "quotations"> } | { kind: "quotation"; q: Pick<Quotation, "status" | "margin_approval" | "pricing_status"> } | { kind: "sales_order"; so: Pick<SalesOrder, "status" | "pi_number" | "purchase_orders" | "lines"> }): NextStep {
  if (record.kind === "requirement") {
    const { status, quotations } = record.r;
    if (status === "new") return { kind: "analyse", label: "Analyse with AI" };
    if (status === "analysing") return quotations.length ? { kind: "send_quotation", label: "Open the draft quotation" } : { kind: "draft_quotation", label: "Draft quotation" };
    if (status === "quoted") return { kind: "follow_up", label: "Log follow-up" };
    return { kind: "none", label: "" };
  }
  if (record.kind === "quotation") {
    const { status, margin_approval, pricing_status } = record.q;
    if (status === "draft") {
      if (margin_approval?.required && margin_approval.status !== "requested") return { kind: "request_margin_approval", label: "Request margin approval" };
      return { kind: "send_quotation", label: pricing_status === "complete" ? "Approve & send" : "Finish pricing" };
    }
    if (status === "sent") return { kind: "convert", label: "Convert to sales order" };
    if (status === "rejected" || status === "expired") return { kind: "revise", label: "Revise quotation" };
    return { kind: "none", label: "" };
  }
  const { status, pi_number, purchase_orders, lines } = record.so;
  if (status === "draft") return pi_number ? { kind: "confirm", label: "Confirm order" } : { kind: "issue_pi", label: "Issue proforma" };
  if (status === "pi_issued") return { kind: "confirm", label: "Confirm order" };
  if (status === "confirmed" && !purchase_orders.length && lines.some((l) => l.supplier_id)) return { kind: "create_purchase_orders", label: "Create purchase orders" };
  if (status === "confirmed" || status === "partially_shipped") return { kind: "create_shipment", label: "Create shipment" };
  if (status === "shipped") return { kind: "close", label: "Close order" };
  return { kind: "none", label: "" };
}
