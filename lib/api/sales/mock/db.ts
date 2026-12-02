/**
 * The in-memory sales database behind every sales mock adapter (pipeline, enquiries, quotations,
 * sales orders, proforma invoices). One shared state, because the domains are linked: sending a
 * quotation moves its enquiry to "quoted", accepting it creates a sales order, archiving checks
 * dependents across all three. `resetSalesMock()` restores the fixtures (tests call it).
 */
import { createMockStore, mockPage, type MockStore } from "@/lib/api/core/mock";
import { dec, sum } from "../decimal";
import { minorUnits } from "../currency";
import { QUOTATION_LIVE, statusLabel } from "../states";
import { customerById, MOCK_WORKSPACE } from "../fixtures/directory";
import { seedSales } from "../fixtures/seed";
import { currentDemo } from "@/lib/auth/demo";
import { mockAiFeatures } from "@/lib/api/me/mock";
import { canSeeCosts, permissionsForRole } from "@/lib/permissions";
import type {
  CostSheet,
  CurrencyTotal,
  Interaction,
  LineCancellation,
  MarginApproval,
  OrderGroupBy,
  PurchaseOrderDetail,
  Quotation,
  QuotationResponse,
  QuotationRow,
  Requirement,
  RequirementAnalysis,
  RequirementRow,
  SalesOrder,
  SalesOrderRow,
  SalesOrderVersion,
  ShipmentRead,
} from "../types";

/** A shipment line that points at a sales-order line (what fulfilment and amendments look at). */
export interface ShipmentLineFact {
  sales_order_line_id: string;
  shipment_id: string;
  shipment_ref: string;
  shipment_status: string;
  ops_state: string;
  quantity: string;
  unit: string;
}

export type Role = "owner" | "admin" | "sales" | "operations" | "purchasing" | "finance" | "viewer";

export interface SalesMockSettings {
  /** Workspace margin floor (%), null when none is set. */
  marginFloorPct: string | null;
  /** The signed-in person can see supplier costs and margins (ADR 0025). */
  costsVisible: boolean;
  role: Role;
  me: string;
  /** Approval limit for margin approvals (non-owners), in `currency`. */
  approvalLimit: { amount: string; currency: string } | null;
  baseCurrency: string;
  /** AI features switched on (analysis, Draft with AI); off → 409 ai_feature_disabled. */
  aiEnabled: boolean;
}

export interface SalesDb {
  requirements: MockStore<Requirement>;
  quotations: MockStore<Quotation>;
  salesOrders: MockStore<SalesOrder>;
  analyses: Map<string, RequirementAnalysis>;
  responses: Map<string, QuotationResponse[]>;
  costSheets: Map<string, CostSheet>;
  soVersions: Map<string, SalesOrderVersion[]>;
  cancellations: LineCancellation[];
  shipmentLines: ShipmentLineFact[];
  purchased: { sales_order_line_id: string; quantity: string; unit: string }[];
  purchaseOrders: PurchaseOrderDetail[];
  shipments: ShipmentRead[];
  interactions: Interaction[];
  /** Who prepared each quotation (margin approvals can't be self-approved). */
  createdBy: Map<string, string>;
  counters: Record<"rfq" | "quotation" | "sales_order" | "proforma" | "purchase_order" | "shipment" | "document", number>;
  settings: SalesMockSettings;
}

function defaultSettings(): SalesMockSettings {
  return {
    marginFloorPct: MOCK_WORKSPACE.margin_floor_pct,
    costsVisible: true,
    role: "owner",
    me: MOCK_WORKSPACE.me,
    approvalLimit: { ...MOCK_WORKSPACE.approval_limit },
    baseCurrency: MOCK_WORKSPACE.base_currency,
    aiEnabled: true,
  };
}

function build(): SalesDb {
  const s = seedSales();
  return {
    requirements: createMockStore(s.requirements, { idPrefix: "req", label: "Requirement" }),
    quotations: createMockStore(s.quotations, { idPrefix: "quo", label: "Quotation" }),
    salesOrders: createMockStore(s.salesOrders, { idPrefix: "so", label: "Sales order" }),
    analyses: new Map(s.analyses.map((a) => [a.requirement_id, a])),
    responses: s.responses,
    costSheets: new Map(s.costSheets.map((c) => [c.quotation_id, c])),
    soVersions: s.soVersions,
    cancellations: s.cancellations,
    shipmentLines: s.shipmentLines,
    purchased: s.purchased,
    purchaseOrders: s.purchaseOrders,
    shipments: [],
    interactions: s.interactions,
    createdBy: s.createdBy,
    counters: { ...s.counters },
    settings: defaultSettings(),
  };
}

let db: SalesDb | null = null;

/** Settings a test pinned with resetSalesMock(); the rest follow the signed-in demo person and the AI switch. */
let pinned: Partial<SalesMockSettings> = {};

/**
 * The mock answers as the person signed in now (F0 demo identity: role, costs visible, user id) and with
 * the workspace's AI switch (F0 mock gates), unless a test pinned a value.
 */
function syncSettings(d: SalesDb): void {
  const demo = currentDemo();
  if (demo) {
    const role = demo.identity.role as Role;
    if (pinned.role === undefined) d.settings.role = role;
    if (pinned.costsVisible === undefined) d.settings.costsVisible = canSeeCosts(permissionsForRole(demo.identity.role));
    if (pinned.me === undefined) d.settings.me = demo.identity.userId;
  }
  if (pinned.aiEnabled === undefined) {
    try {
      d.settings.aiEnabled = mockAiFeatures().enabled;
    } catch {
      /* gates not available (tests without the me mocks): keep the default */
    }
  }
}

export function salesDb(): SalesDb {
  db ??= build();
  syncSettings(db);
  return db;
}

/** Back to the fixtures (tests, the dev catalogue's "reset demo"). */
export function resetSalesMock(settings: Partial<SalesMockSettings> = {}): SalesDb {
  db = build();
  pinned = { ...settings };
  Object.assign(db.settings, settings);
  return db;
}

/* ------------------------------------------------------------------ helpers */

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(days: number, from = todayIso()): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

let uuidSeq = 0;
/** A fresh UUID-shaped id for records the mock creates. */
export function newId(): string {
  uuidSeq += 1;
  const rand = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, "0");
  return `${rand}-${String(uuidSeq % 10000).padStart(4, "0")}-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}

const YY = () => String(new Date().getUTCFullYear()).slice(2);

/** The next number in a series, the way the workspace numbering (SET-11) would issue it. */
export function nextNumber(kind: keyof SalesDb["counters"]): string {
  const d = salesDb();
  d.counters[kind] += 1;
  const n = d.counters[kind];
  const prefix = { rfq: "RFQ", quotation: "QT", sales_order: "SO", proforma: "PI", purchase_order: "PO", shipment: "EXP", document: "DOC" }[kind];
  return kind === "shipment" ? `${prefix}-${String(n).padStart(4, "0")}` : `${prefix}-${YY()}-${String(n).padStart(4, "0")}`;
}

export function customerName(id: string | null | undefined): string | null {
  return customerById(id)?.name ?? null;
}

function omit<T extends object, K extends string>(obj: T, keys: readonly K[]): Omit<T, K> {
  const out = { ...obj } as Record<string, unknown>;
  for (const k of keys) delete out[k];
  return out as Omit<T, K>;
}

/* ------------------------------------------------------------------ margin gate (QUO-07) */

export interface MarginGate {
  floorPct: string | null;
  belowFloor: boolean;
  /** Below the floor and not covered by an approval of at least this margin. */
  required: boolean;
}

export function marginGate(q: Pick<Quotation, "margin_pct" | "margin_approval">, floorPct: string | null): MarginGate {
  const margin = q.margin_pct ?? null;
  const below = floorPct !== null && margin !== null && dec(margin).lt(floorPct);
  const a = q.margin_approval;
  const approved = a?.status === "approved" && !!a.approved_margin_pct && margin !== null && dec(margin).gte(a.approved_margin_pct);
  return { floorPct, belowFloor: below, required: below && !approved };
}

const MARGIN_LABELS: Record<string, string> = { requested: "Approval requested", approved: "Approved", rejected: "Rejected" };

function marginApprovalRead(q: Quotation, visible: boolean, floorPct: string | null): MarginApproval {
  const gate = marginGate(q, floorPct);
  const a = q.margin_approval;
  return {
    status: a?.status ?? null,
    label: a?.status ? MARGIN_LABELS[a.status] : null,
    approved_margin_pct: visible ? (a?.approved_margin_pct ?? null) : null,
    note: a?.note ?? null,
    by: a?.by ?? null,
    at: a?.at ?? null,
    floor_pct: visible ? floorPct : null,
    below_floor: gate.belowFloor,
    required: gate.required,
  };
}

/* ------------------------------------------------------------------ projections (what the API returns) */

const COST_LINE_KEYS = ["unit_cost", "cost_source", "cost_source_ref", "supplier_id"] as const;

function redactHeader<T extends { cost_total?: string | null; margin_amount?: string | null; margin_pct?: string | null; costs_visible?: boolean }>(row: T, visible: boolean): T {
  if (visible) return { ...row, costs_visible: true };
  return { ...row, cost_total: null, margin_amount: null, margin_pct: null, costs_visible: false };
}

function redactLines<L extends object>(lines: L[], visible: boolean): L[] {
  if (visible) return lines;
  return lines.map((l) => {
    const out = { ...l } as Record<string, unknown>;
    for (const k of COST_LINE_KEYS) if (k in out) out[k] = null;
    return out as L;
  });
}

export function requirementDetail(r: Requirement): Requirement {
  const d = salesDb();
  const quotations = d.quotations
    .list({ filter: (q) => q.requirement_id === r.id })
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((q) => ({ id: q.id, revision: q.revision, status: q.status, total_amount: q.total_amount, created_at: q.created_at }));
  return { ...r, customer_name: customerName(r.customer_id), quotations };
}

export function requirementRow(r: Requirement): RequirementRow {
  return omit({ ...r, customer_name: customerName(r.customer_id) }, ["lines", "quotations"] as const);
}

export function quotationDetail(q: Quotation): Quotation {
  const d = salesDb();
  const visible = d.settings.costsVisible;
  const revisions = d.quotations
    .list({ includeArchived: true, filter: (x) => x.ref === q.ref && !x.archived_at })
    .sort((a, b) => a.revision - b.revision)
    .map((x) => ({ id: x.id, revision: x.revision, status: x.status, total_amount: x.total_amount, created_at: x.created_at }));
  const detail: Quotation = {
    ...q,
    customer_name: customerName(q.customer_id),
    revisions,
    responses: structuredClone(d.responses.get(q.id) ?? []),
    margin_approval: marginApprovalRead(q, visible, d.settings.marginFloorPct),
    margin_approval_status: q.margin_approval?.status ?? null,
    lines: redactLines(q.lines, visible),
  };
  return redactHeader(detail, visible);
}

export function quotationRow(q: Quotation): QuotationRow {
  const visible = salesDb().settings.costsVisible;
  const row = omit({ ...q, customer_name: customerName(q.customer_id), margin_approval_status: q.margin_approval?.status ?? null }, [
    "lines",
    "revisions",
    "responses",
    "margin_approval",
    "document",
    "sales_order_id",
  ] as const);
  return redactHeader(row, visible);
}

export function salesOrderDetail(so: SalesOrder): SalesOrder {
  const visible = salesDb().settings.costsVisible;
  return redactHeader({ ...so, customer_name: customerName(so.customer_id), lines: redactLines(so.lines, visible) }, visible);
}

export function salesOrderRow(so: SalesOrder): SalesOrderRow {
  const visible = salesDb().settings.costsVisible;
  return redactHeader(omit({ ...so, customer_name: customerName(so.customer_id) }, ["lines", "purchase_orders", "proforma_document"] as const), visible);
}

/* ------------------------------------------------------------------ lists and boards */

export const BOARD_PER_GROUP = 20;

export interface ListArgs<S extends string> {
  status?: readonly S[] | null;
  customer_id?: string | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number | null;
}

export function matchesText(q: string | null | undefined, ...fields: (string | null | undefined)[]): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return fields.some((f) => (f ?? "").toLowerCase().includes(needle));
}

export function page<T>(rows: T[], args: { cursor?: string | null; limit?: number | null }) {
  return mockPage(rows, { cursor: args.cursor, limit: args.limit ?? undefined });
}

/** Per-currency totals of `total_amount`, each at its minor unit. */
export function currencyTotals(rows: { currency: string | null; total_amount?: string | null }[]): CurrencyTotal[] {
  const by = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.currency || !r.total_amount) continue;
    by.set(r.currency, [...(by.get(r.currency) ?? []), r.total_amount]);
  }
  return [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amounts]) => ({ currency, amount: sum(amounts).toFixed(minorUnits(currency) ?? 2) }));
}

/**
 * `group_by=stage|customer` boards: groups with counts and totals for the whole list and the first
 * `BOARD_PER_GROUP` rows of each (the backend's `_board`).
 */
export function board<T extends { status: string; customer_id: string | null; currency: string | null; total_amount?: string | null }>(
  rows: T[],
  groupBy: OrderGroupBy,
  statuses: readonly string[],
  opts: { showEmpty?: boolean; totalsVisible: boolean },
) {
  const groups: { key: string; label: string; items: T[] }[] = [];
  if (groupBy === "stage") {
    for (const s of statuses) {
      const items = rows.filter((r) => r.status === s);
      if (items.length || opts.showEmpty) groups.push({ key: s, label: statusLabel(s), items });
    }
  } else {
    const by = new Map<string, T[]>();
    for (const r of rows) {
      const key = r.customer_id ?? "none";
      by.set(key, [...(by.get(key) ?? []), r]);
    }
    const labelOf = (k: string) => (k === "none" ? "No customer" : (customerName(k) ?? "No customer"));
    const keys = [...by.keys()].sort((a, b) => Number(a === "none") - Number(b === "none") || labelOf(a).localeCompare(labelOf(b), undefined, { sensitivity: "base" }));
    for (const k of keys) groups.push({ key: k, label: labelOf(k), items: by.get(k)! });
  }
  return {
    group_by: groupBy,
    groups: groups.map((g) => ({
      key: g.key,
      label: g.label,
      count: g.items.length,
      items: g.items.slice(0, BOARD_PER_GROUP),
      next_cursor: g.items.length > BOARD_PER_GROUP ? String(BOARD_PER_GROUP) : null,
      totals: opts.totalsVisible ? currencyTotals(g.items) : [],
    })),
  };
}

export const QUOTATION_LIVE_STATUSES = [...QUOTATION_LIVE];
