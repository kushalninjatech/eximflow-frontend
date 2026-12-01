/**
 * The report catalogue (RPT-01): every report's columns, filters, group-bys, default sort and chart. The server
 * owns this list (`GET /reports`); the mock serves it from here and the UI reads it only through the API, so a
 * new report needs no frontend change beyond its catalogue strings.
 *
 * Phases follow SCREEN_INVENTORY group O: C7 = order book … export register; P1 = LC, sales, margin, freight,
 * licences. Pack-specific reports (realisation, incentives, licences) list the packs that have the concept.
 */
import type { Aggregate, ColumnSensitivity, ColumnType, ReportColumn, ReportDefinition, ReportFilterDef, ReportKey } from "./types";
import type { PackTerm } from "@/lib/packs";

interface ColOpts {
  agg?: Aggregate;
  hidden?: boolean;
  sens?: ColumnSensitivity;
  term?: PackTerm;
  options?: string[];
  pinned?: boolean;
  sortable?: boolean;
}

function col(key: string, label: string, type: ColumnType, o: ColOpts = {}): ReportColumn {
  return {
    key,
    label,
    type,
    pack_term: o.term ?? null,
    sortable: o.sortable ?? type !== "tracks",
    default_visible: !o.hidden,
    aggregate: o.agg ?? null,
    sensitivity: o.sens ?? null,
    ...(o.options ? { options: o.options } : {}),
    ...(o.pinned ? { pinned: true } : {}),
  };
}

function flt(key: string, label: string, type: ReportFilterDef["type"], o: Partial<ReportFilterDef> = {}): ReportFilterDef {
  return { key, label, type, ...o };
}

const g = (key: string, label: string) => ({ key, label });

export const SHIPMENT_PHASES = ["planning", "pre_shipment", "in_transit", "post_shipment", "closed", "on_hold"] as const;
export const SO_STATUSES = ["confirmed", "part_shipped"] as const;
export const DOC_STATUSES = ["missing", "draft", "in_review", "rejected"] as const;
export const DOC_TYPES = ["commercial_invoice", "packing_list", "certificate_of_origin", "bill_of_lading", "insurance_certificate", "phytosanitary", "inspection_certificate", "shipping_instructions", "vgm"] as const;
export const REALISATION_STATUSES = ["open", "part_realised", "overdue", "extension_requested", "realised"] as const;
export const INCENTIVE_STATUSES = ["not_claimed", "claimed", "sanctioned", "credited", "rejected"] as const;
export const INCENTIVE_SCHEMES = ["rodtep", "drawback", "rosctl"] as const;
export const LC_STATUSES = ["advised", "confirmed", "partly_utilised", "fully_utilised", "expired"] as const;
export const LICENCE_TYPES = ["advance_authorisation", "epcg"] as const;
export const LICENCE_STATUSES = ["open", "eo_fulfilled", "redeemed", "lapsed"] as const;
export const AGEING_BUCKETS = ["current", "1_30", "31_60", "61_90", "90_plus"] as const;
export const PRODUCT_CATEGORIES = ["spices", "food", "textiles", "chemicals", "engineering"] as const;
export const SALES_DIMENSIONS = ["product", "category", "country", "buyer", "salesperson", "month", "quarter"] as const;

const ALL_FORMATS = ["xlsx", "csv", "pdf"] as const;

export const REPORTS: readonly ReportDefinition[] = [
  {
    key: "order-book",
    screen: "RPT-03",
    title: "Order book",
    description: "Open sales orders line by line: ordered, shipped and balance, with delays against the promised date.",
    category: "sales",
    phase: "C7",
    route: "/reports/order-book",
    columns: [
      col("order", "Order", "ref", { pinned: true }),
      col("buyer", "Buyer", "party"),
      col("product", "Product", "text"),
      col("ordered", "Ordered", "quantity", { agg: "sum" }),
      col("shipped", "Shipped", "quantity", { agg: "sum" }),
      col("balance", "Balance", "quantity", { agg: "sum" }),
      col("fulfilment", "Shipped %", "percent", { hidden: true }),
      col("balance_value", "Balance value", "money", { agg: "sum" }),
      col("balance_value_base", "Balance value (base)", "money_base", { agg: "sum" }),
      col("promised", "Promised ship date", "date"),
      col("delay_days", "Delay", "days", { agg: "max" }),
      col("salesperson", "Salesperson", "person"),
      col("status", "Status", "status", { options: [...SO_STATUSES] }),
      col("order_date", "Order date", "date", { hidden: true }),
    ],
    filters: [
      flt("buyer", "Buyer", "party", { party_role: "buyer", multiple: true }),
      flt("country", "Buyer country", "country", { multiple: true }),
      flt("salesperson", "Salesperson", "person", { multiple: true }),
      flt("status", "Status", "enum", { options: [...SO_STATUSES], multiple: true }),
      flt("promised", "Promised ship date", "date_range"),
      flt("delayed", "Delayed only", "boolean"),
      flt("currency", "Currency", "currency", { multiple: true }),
    ],
    group_by: [g("buyer", "Buyer"), g("product", "Product"), g("salesperson", "Salesperson"), g("country", "Buyer country"), g("promised_month", "Promised month")],
    default_group_by: null,
    default_sort: "-delay_days",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "hbar", measure: "balance_value_base", dimension: "buyer", top: 8 },
    formats: [...ALL_FORMATS],
  },
  {
    key: "shipment-register",
    screen: "RPT-04",
    title: "Shipment register",
    description: "Every shipment with its dates, the four status tracks and open exceptions.",
    category: "shipments",
    phase: "C7",
    route: "/reports/shipments",
    columns: [
      col("shipment", "Shipment", "ref", { pinned: true }),
      col("buyer", "Buyer", "party"),
      col("phase", "Phase", "status", { options: [...SHIPMENT_PHASES] }),
      col("tracks", "Tracks", "tracks"),
      col("pol", "Port of loading", "port"),
      col("pod", "Port of discharge", "port"),
      col("mode", "Mode", "status", { options: ["sea_fcl", "sea_lcl", "air"] }),
      col("carrier", "Carrier", "text"),
      col("etd", "ETD", "date"),
      col("eta", "ETA", "date"),
      col("atd", "Sailed", "date", { hidden: true }),
      col("containers", "Containers", "number", { agg: "sum" }),
      col("exceptions", "Exceptions", "number", { agg: "sum" }),
      col("value", "Value", "money", { agg: "sum" }),
      col("value_base", "Value (base)", "money_base", { agg: "sum" }),
      col("owner", "Owner", "person", { hidden: true }),
    ],
    filters: [
      flt("phase", "Phase", "enum", { options: [...SHIPMENT_PHASES], multiple: true }),
      flt("etd", "ETD", "date_range"),
      flt("buyer", "Buyer", "party", { party_role: "buyer", multiple: true }),
      flt("country", "Destination country", "country", { multiple: true }),
      flt("carrier", "Carrier", "text"),
      flt("mode", "Mode", "enum", { options: ["sea_fcl", "sea_lcl", "air"], multiple: true }),
      flt("has_exceptions", "With exceptions", "boolean"),
    ],
    group_by: [g("phase", "Phase"), g("buyer", "Buyer"), g("carrier", "Carrier"), g("country", "Destination country"), g("etd_month", "ETD month")],
    default_group_by: null,
    default_sort: "etd",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "stacked_bar", measure: "count", dimension: "etd_month", series_by: "phase" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "pending-documents",
    screen: "RPT-05",
    title: "Pending documents",
    description: "Required documents that aren't ready yet, by shipment, owner and deadline.",
    category: "shipments",
    phase: "C7",
    route: "/reports/pending-documents",
    columns: [
      col("shipment", "Shipment", "ref", { pinned: true }),
      col("document", "Document", "status", { options: [...DOC_TYPES] }),
      col("status", "Status", "status", { options: [...DOC_STATUSES] }),
      col("owner", "Owner", "person"),
      col("due", "Deadline", "deadline"),
      col("blocking", "Blocks shipping", "boolean"),
      col("buyer", "Buyer", "party"),
      col("etd", "ETD", "date", { hidden: true }),
    ],
    filters: [
      flt("owner", "Owner", "person", { multiple: true }),
      flt("document", "Document", "enum", { options: [...DOC_TYPES], multiple: true }),
      flt("status", "Status", "enum", { options: [...DOC_STATUSES], multiple: true }),
      flt("due", "Deadline", "date_range"),
      flt("overdue", "Overdue only", "boolean"),
      flt("blocking", "Blocking only", "boolean"),
    ],
    group_by: [g("shipment", "Shipment"), g("owner", "Owner"), g("document", "Document"), g("status", "Status")],
    default_group_by: "shipment",
    default_sort: "due",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "hbar", measure: "count", dimension: "owner", series_by: "status" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "ageing",
    screen: "RPT-06",
    title: "Receivables ageing",
    description: "What each buyer owes, in age buckets, in the invoice currency and in your base currency.",
    category: "money",
    phase: "C7",
    route: "/reports/ageing",
    columns: [
      col("buyer", "Buyer", "party", { pinned: true }),
      col("currency", "Currency", "text"),
      col("invoices", "Invoices", "number", { agg: "sum" }),
      col("current", "Not due", "money", { agg: "sum", sens: "finance" }),
      col("1_30", "1–30 days", "money", { agg: "sum", sens: "finance" }),
      col("31_60", "31–60 days", "money", { agg: "sum", sens: "finance" }),
      col("61_90", "61–90 days", "money", { agg: "sum", sens: "finance" }),
      col("90_plus", "Over 90 days", "money", { agg: "sum", sens: "finance" }),
      col("total", "Total", "money", { agg: "sum", sens: "finance" }),
      col("total_base", "Total (base)", "money_base", { agg: "sum", sens: "finance" }),
      col("secured", "Secured by LC", "money", { agg: "sum", sens: "finance", hidden: true }),
    ],
    // Mirrors `GET /payments/ageing` (group_by=buyer, currency, rate_source): only what that endpoint can filter.
    filters: [
      flt("currency", "Currency", "currency", { multiple: true }),
      flt("overdue_only", "Overdue only", "boolean"),
    ],
    group_by: [g("currency", "Currency")],
    default_group_by: null,
    default_sort: "-total_base",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "stacked_bar", measure: "total_base", dimension: "buyer", series_by: "bucket", top: 8 },
    formats: [...ALL_FORMATS],
  },
  {
    key: "realisation",
    screen: "RPT-07",
    title: "Realisation pending",
    description: "Export declarations whose proceeds aren't fully received yet, by due date.",
    category: "compliance",
    phase: "C7",
    route: "/reports/realisation",
    columns: [
      col("declaration", "Declaration", "ref", { pinned: true, term: "exportDeclarationShort" }),
      col("declaration_date", "Declaration date", "date"),
      col("shipment", "Shipment", "ref"),
      col("buyer", "Buyer", "party"),
      col("invoice_value", "Invoice value", "money", { agg: "sum", sens: "finance" }),
      col("realised", "Received", "money", { agg: "sum", sens: "finance" }),
      col("outstanding", "Outstanding", "money", { agg: "sum", sens: "finance" }),
      col("outstanding_base", "Outstanding (base)", "money_base", { agg: "sum", sens: "finance" }),
      col("due", "Due by", "deadline"),
      col("status", "Status", "status", { options: [...REALISATION_STATUSES] }),
      col("certificate", "Certificate", "ref", { term: "proceedsCertificate", hidden: true }),
    ],
    filters: [
      flt("due", "Due by", "date_range"),
      flt("status", "Status", "enum", { options: [...REALISATION_STATUSES], multiple: true }),
      flt("buyer", "Buyer", "party", { party_role: "buyer", multiple: true }),
      flt("currency", "Currency", "currency", { multiple: true }),
      flt("overdue", "Overdue only", "boolean"),
    ],
    group_by: [g("due_month", "Due month"), g("buyer", "Buyer"), g("currency", "Currency"), g("status", "Status")],
    default_group_by: null,
    default_sort: "due",
    requires: ["trade:read"],
    packs: ["IN", "BD", "LK", "PK", "NG", "EG"],
    chart: { kind: "bar", measure: "outstanding_base", dimension: "due_month" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "incentives",
    screen: "RPT-08",
    title: "Incentives pending",
    description: "Export incentive claims by scheme and status, with what's still to come in.",
    category: "compliance",
    phase: "C7",
    route: "/reports/incentives",
    columns: [
      col("declaration", "Declaration", "ref", { pinned: true, term: "exportDeclarationShort" }),
      col("shipment", "Shipment", "ref"),
      col("scheme", "Scheme", "status", { options: [...INCENTIVE_SCHEMES] }),
      col("amount", "Amount", "money_base", { agg: "sum", sens: "finance" }),
      col("status", "Status", "status", { options: [...INCENTIVE_STATUSES] }),
      col("claimed_on", "Claimed", "date"),
      col("credited_on", "Credited", "date"),
      col("age_days", "Days since shipping", "days", { agg: "avg" }),
    ],
    filters: [
      flt("scheme", "Scheme", "enum", { options: [...INCENTIVE_SCHEMES], multiple: true }),
      flt("status", "Status", "enum", { options: [...INCENTIVE_STATUSES], multiple: true }),
      flt("shipped", "Shipped", "date_range"),
    ],
    group_by: [g("scheme", "Scheme"), g("status", "Status"), g("shipped_month", "Shipped month")],
    default_group_by: "status",
    default_sort: "-age_days",
    requires: ["trade:read"],
    packs: ["IN"],
    chart: { kind: "stacked_bar", measure: "amount", dimension: "scheme", series_by: "status" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "export-register",
    screen: "RPT-09",
    title: "Export register",
    description: "Every export invoice with its declaration, port, buyer, HS code, FOB value, bill of lading and proceeds.",
    category: "compliance",
    phase: "C7",
    route: "/reports/export-register",
    columns: [
      col("invoice", "Invoice", "ref", { pinned: true }),
      col("invoice_date", "Invoice date", "date"),
      col("declaration", "Declaration", "ref", { term: "exportDeclarationShort" }),
      col("declaration_date", "Declaration date", "date", { hidden: true }),
      col("port", "Port", "port"),
      col("buyer", "Buyer", "party"),
      col("country", "Destination", "country"),
      col("hs_code", "HS code", "text"),
      col("fob", "FOB", "money", { agg: "sum" }),
      col("fob_base", "FOB (base)", "money_base", { agg: "sum" }),
      col("bl", "Bill of lading", "ref"),
      col("realisation", "Proceeds", "status", { options: [...REALISATION_STATUSES] }),
      col("certificate", "Certificate", "ref", { term: "proceedsCertificate" }),
    ],
    filters: [
      flt("invoice_date", "Invoice date", "date_range"),
      flt("buyer", "Buyer", "party", { party_role: "buyer", multiple: true }),
      flt("country", "Destination", "country", { multiple: true }),
      flt("port", "Port", "port", { multiple: true }),
      flt("currency", "Currency", "currency", { multiple: true }),
      flt("hs_code", "HS code starts with", "text", { match: "prefix" }),
      flt("realisation", "Proceeds", "enum", { options: [...REALISATION_STATUSES], multiple: true }),
    ],
    group_by: [g("invoice_month", "Invoice month"), g("buyer", "Buyer"), g("country", "Destination"), g("port", "Port"), g("hs_chapter", "HS chapter")],
    default_group_by: null,
    default_sort: "-invoice_date",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "bar", measure: "fob_base", dimension: "invoice_month" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "lc",
    screen: "RPT-10",
    title: "LC register",
    description: "Letters of credit with what's left to draw and the deadlines that matter: expiry, latest shipment, presentation.",
    category: "money",
    phase: "P1",
    route: "/reports/lc",
    columns: [
      col("lc", "LC", "ref", { pinned: true }),
      col("buyer", "Applicant", "party"),
      col("bank", "Issuing bank", "text"),
      col("amount", "Amount", "money", { agg: "sum" }),
      col("utilised", "Drawn", "money", { agg: "sum" }),
      col("balance", "Balance", "money", { agg: "sum" }),
      col("balance_base", "Balance (base)", "money_base", { agg: "sum" }),
      col("latest_shipment", "Latest shipment", "deadline"),
      col("expiry", "Expiry", "deadline"),
      col("presentation_days", "Presentation days", "number", { hidden: true }),
      col("status", "Status", "status", { options: [...LC_STATUSES] }),
    ],
    filters: [
      flt("status", "Status", "enum", { options: [...LC_STATUSES], multiple: true }),
      flt("expiry", "Expiry", "date_range"),
      flt("buyer", "Applicant", "party", { party_role: "buyer", multiple: true }),
      flt("currency", "Currency", "currency", { multiple: true }),
    ],
    group_by: [g("buyer", "Applicant"), g("bank", "Issuing bank"), g("currency", "Currency"), g("status", "Status"), g("expiry_month", "Expiry month")],
    default_group_by: null,
    default_sort: "expiry",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "bar", measure: "balance_base", dimension: "expiry_month" },
    formats: [...ALL_FORMATS],
  },
  {
    key: "sales",
    screen: "RPT-11",
    title: "Sales analysis",
    description: "Orders by product, country, buyer, salesperson or period, compared with the period before.",
    category: "sales",
    phase: "P1",
    route: "/reports/sales",
    columns: [
      col("dimension", "Name", "text", { pinned: true }),
      col("orders", "Orders", "number"),
      col("quantity", "Quantity", "quantity", { agg: "sum" }),
      col("value_base", "Value (base)", "money_base", { agg: "sum" }),
      col("previous_base", "Previous period", "money_base", { agg: "sum" }),
      col("change", "Change", "percent"),
      col("share", "Share", "percent"),
    ],
    filters: [
      flt("period", "Period", "date_range"),
      flt("compare", "Compare with", "enum", { options: ["previous_period", "previous_year", "none"] }),
      flt("country", "Buyer country", "country", { multiple: true }),
      flt("category", "Product category", "enum", { multiple: true, options: [...PRODUCT_CATEGORIES] }),
      flt("salesperson", "Salesperson", "person", { multiple: true }),
    ],
    group_by: SALES_DIMENSIONS.map((d) => g(d, d[0].toUpperCase() + d.slice(1))),
    default_group_by: "product",
    default_sort: "-value_base",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "hbar", measure: "value_base", dimension: "dimension", top: 10 },
    formats: [...ALL_FORMATS],
  },
  {
    key: "margin",
    screen: "RPT-12",
    title: "Margin by shipment",
    description: "Costed margin against actual margin per shipment, and where the difference came from.",
    category: "money",
    phase: "P1",
    route: "/reports/margin",
    columns: [
      col("shipment", "Shipment", "ref", { pinned: true }),
      col("buyer", "Buyer", "party"),
      col("revenue_base", "Revenue", "money_base", { agg: "sum" }),
      col("costed_cost_base", "Costed cost", "money_base", { agg: "sum", sens: "cost" }),
      col("costed_margin", "Costed margin", "percent", { sens: "cost" }),
      col("actual_cost_base", "Actual cost", "money_base", { agg: "sum", sens: "cost" }),
      col("actual_margin", "Actual margin", "percent", { sens: "cost" }),
      col("variance_base", "Variance", "money_base", { agg: "sum", sens: "cost" }),
      col("variance_driver", "Main driver", "status", { sens: "cost", options: ["freight", "purchase", "fx", "duties", "other", "none"] }),
      col("etd", "ETD", "date", { hidden: true }),
    ],
    filters: [
      flt("etd", "ETD", "date_range"),
      flt("buyer", "Buyer", "party", { party_role: "buyer", multiple: true }),
      flt("below_costed", "Below costed margin", "boolean"),
    ],
    group_by: [g("buyer", "Buyer"), g("etd_month", "ETD month"), g("variance_driver", "Main driver")],
    default_group_by: null,
    default_sort: "variance_base",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "diverging_bar", measure: "variance_base", dimension: "shipment", top: 12 },
    formats: [...ALL_FORMATS],
  },
  {
    key: "freight",
    screen: "RPT-13",
    title: "Freight and logistics cost",
    description: "What moving goods costs by lane, carrier and forwarder: per container, transit time and on-time rate.",
    category: "shipments",
    phase: "P1",
    route: "/reports/freight",
    columns: [
      col("shipment", "Shipment", "ref", { pinned: true }),
      col("lane", "Lane", "text"),
      col("carrier", "Carrier", "text"),
      col("forwarder", "Forwarder", "text"),
      col("teu", "TEU", "number", { agg: "sum" }),
      col("freight_base", "Freight", "money_base", { agg: "sum", sens: "cost" }),
      col("local_base", "Local charges", "money_base", { agg: "sum", sens: "cost" }),
      col("per_teu_base", "Per TEU", "money_base", { agg: "avg", sens: "cost" }),
      col("transit_days", "Transit days", "days", { agg: "avg" }),
      col("on_time", "On time", "boolean"),
      col("etd", "ETD", "date", { hidden: true }),
    ],
    filters: [
      flt("etd", "ETD", "date_range"),
      flt("carrier", "Carrier", "text"),
      flt("forwarder", "Forwarder", "text"),
      flt("mode", "Mode", "enum", { options: ["sea_fcl", "sea_lcl", "air"], multiple: true }),
    ],
    group_by: [g("lane", "Lane"), g("carrier", "Carrier"), g("forwarder", "Forwarder"), g("etd_month", "ETD month")],
    default_group_by: "lane",
    default_sort: "-freight_base",
    requires: ["trade:read"],
    packs: null,
    chart: { kind: "hbar", measure: "per_teu_base", dimension: "lane", top: 8 },
    formats: [...ALL_FORMATS],
  },
  {
    key: "licences",
    screen: "RPT-14",
    title: "Licence obligations",
    description: "Export obligations against duty-free import licences: required, fulfilled, what's left and by when.",
    category: "compliance",
    phase: "P1",
    route: "/reports/licences",
    columns: [
      col("licence", "Licence", "ref", { pinned: true }),
      col("type", "Type", "status", { options: [...LICENCE_TYPES] }),
      col("issued", "Issued", "date"),
      col("eo_required_base", "Obligation", "money_base", { agg: "sum" }),
      col("eo_fulfilled_base", "Fulfilled", "money_base", { agg: "sum" }),
      col("eo_balance_base", "Left to export", "money_base", { agg: "sum" }),
      col("fulfilled", "Fulfilled %", "percent"),
      col("eo_deadline", "Obligation ends", "deadline"),
      col("status", "Status", "status", { options: [...LICENCE_STATUSES] }),
    ],
    filters: [
      flt("type", "Type", "enum", { options: [...LICENCE_TYPES], multiple: true }),
      flt("status", "Status", "enum", { options: [...LICENCE_STATUSES], multiple: true }),
      flt("eo_deadline", "Obligation ends", "date_range"),
    ],
    group_by: [g("type", "Type"), g("status", "Status")],
    default_group_by: null,
    default_sort: "eo_deadline",
    requires: ["trade:read"],
    packs: ["IN"],
    chart: { kind: "meter_list", measure: "fulfilled", dimension: "licence" },
    formats: [...ALL_FORMATS],
  },
];

export const REPORT_KEYS: readonly ReportKey[] = REPORTS.map((r) => r.key);

export function reportDefinition(key: string): ReportDefinition | null {
  return REPORTS.find((r) => r.key === key) ?? null;
}

export function isReportKey(key: string): key is ReportKey {
  return REPORT_KEYS.includes(key as ReportKey);
}

/** The dedicated route for a report (`/reports/shipments`), or the generic viewer. */
export function reportHref(key: ReportKey): string {
  return reportDefinition(key)?.route ?? `/reports/${key}`;
}

/** Route segment → report key (the dedicated routes don't all match the key: `/reports/shipments`). */
export function reportKeyFromRoute(segment: string): ReportKey | null {
  const hit = REPORTS.find((r) => r.route === `/reports/${segment}`) ?? REPORTS.find((r) => r.key === segment);
  return hit?.key ?? null;
}
