import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { DAY } from "@/lib/api/core/mock";
import { dayKey } from "@/lib/dates";
import { ordersFixture, winRateFixture } from "./fixtures";
import { computeKpis, filterOrders, groupOrders, moveInBoard } from "./grouping";
import { stageBlocker, stageMoveRefusal } from "./stage-moves";
import type {
  OrderAction,
  OrderDetail,
  OrderDraft,
  OrderDraftResult,
  OrderRow,
  OrdersBoard,
  OrdersQuery,
  OrderStage,
  OrderStageMoveResult,
  OrdersViewPreferences,
} from "./types";

export type * from "./types";
export { GROUP_DEFS, STAGE_ORDER, NEXT_STEP_ORDER, CHANNEL_ORDER, moveInBoard } from "./grouping";
export { DRAFTING_STAGES, STAGE_NAME, STAGES, stageBlocker, stageMoveRefusal } from "./stage-moves";

export interface OrdersApi {
  list(query: OrdersQuery): Promise<OrdersBoard>;
  get(id: string): Promise<OrderDetail>;
  /** Draft a quotation from the AI analysis. It waits in Approvals; nothing is sent. */
  quotationDraft(id: string): Promise<OrderDraftResult>;
  /** Draft a proforma invoice from the PO. It waits in Approvals. */
  piDraft(id: string): Promise<OrderDraftResult>;
  /** Draft a message (follow-up, clarifying question). It waits in Approvals. */
  messageDraft(id: string, actionKey: string): Promise<OrderDraftResult>;
  /**
   * Move an order to another stage by hand. Moving to "Quotation sent" or "PI issued" creates that draft for
   * Approvals (nothing is sent); moves that skip a step, go backwards or need the buyer are refused (409).
   */
  moveStage(id: string, stage: OrderStage): Promise<OrderStageMoveResult>;
  viewPreferences(): Promise<OrdersViewPreferences>;
  saveViewPreferences(prefs: OrdersViewPreferences): Promise<OrdersViewPreferences>;
}

const http: OrdersApi = {
  list: (q) => request("/orders", { query: { view: q.view, group_by: q.group_by, channel: q.channel, q: q.q, show_empty: q.show_empty } }),
  get: (id) => request(`/orders/${encodeURIComponent(id)}`),
  quotationDraft: (id) => request(`/orders/${encodeURIComponent(id)}/quotation-draft`, { method: "POST" }),
  piDraft: (id) => request(`/orders/${encodeURIComponent(id)}/pi-draft`, { method: "POST" }),
  // TODO(verify): the backend brief lists quotation-draft and pi-draft only; message drafts follow the same shape.
  messageDraft: (id, actionKey) => request(`/orders/${encodeURIComponent(id)}/message-draft`, { method: "POST", body: { action: actionKey } }),
  // TODO(verify): not in backend brief §5 — stage moves from the board.
  moveStage: (id, stage) => request(`/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: { stage } }),
  viewPreferences: () => request("/me/view-preferences/orders"),
  saveViewPreferences: (prefs) => request("/me/view-preferences/orders", { method: "PUT", body: prefs }),
};

/* ---------------- mock adapter: module-level state so the UI reacts ---------------- */

const DEFAULT_PREFS: OrdersViewPreferences = { layout: "board", group_by: "stage", show_empty: false };

let orders: OrderDetail[] | null = null;
let prefs: OrdersViewPreferences = { ...DEFAULT_PREFS };
let draftSeq = 0;

/** The mock keeps the view in localStorage, so it survives a reload like the backend's saved view does. */
const PREF_KEY = "eximflow.view-preferences.orders";

function readPrefs(): OrdersViewPreferences {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(PREF_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<OrdersViewPreferences>) } : prefs;
  } catch {
    return prefs;
  }
}

function writePrefs(next: OrdersViewPreferences | null) {
  try {
    if (next) window.localStorage.setItem(PREF_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(PREF_KEY);
  } catch {
    // storage unavailable: keep it for this session only
  }
}

function store(): OrderDetail[] {
  orders ??= ordersFixture().map((o) => ({ ...o, stage_blocker: stageBlocker(o) }));
  return orders;
}

const conflict = (detail: string) => new ApiError({ title: "Conflict", status: 409, detail });

/** Test helper: back to the fixture state. */
export function resetOrdersMock() {
  orders = null;
  prefs = { ...DEFAULT_PREFS };
  writePrefs(null);
  draftSeq = 0;
}

function toRow(d: OrderDetail): OrderRow {
  return {
    id: d.id, ref: d.ref, previous_refs: d.previous_refs, stage: d.stage, party_id: d.party_id, customer: d.customer,
    product: d.product, quantity: d.quantity, value: d.value, value_estimated: d.value_estimated, status: d.status,
    next_step: d.next_step, priority: d.priority, channel: d.channel, ai_note: d.ai_note, updated_at: d.updated_at,
    dates: d.dates, stage_blocker: stageBlocker(d),
  };
}

function findOrder(id: string): OrderDetail {
  return store().find((o) => o.id === id) ?? mockNotFound(`Order ${id}`);
}

function findAction<K extends OrderAction["kind"]>(o: OrderDetail, kind: K, key?: string): Extract<OrderAction, { kind: K }> {
  const a = o.actions.find((x) => x.kind === kind && (key === undefined || x.key === key));
  if (!a) {
    if (kind === "quotation_draft" || kind === "pi_draft") throw conflict(stageBlocker(o) ?? `${o.ref} has nothing to draft`);
    mockNotFound(`Action ${key ?? kind} on ${o.ref}`);
  }
  if (o.drafts.some((d) => d.action_key === a.key)) throw conflict(`${a.label} is already waiting in Approvals`);
  return a as Extract<OrderAction, { kind: K }>;
}

function newDraft(o: OrderDetail, action: OrderAction, kind: OrderDraft["kind"], ref: string | null, text: string): OrderDraft {
  draftSeq += 1;
  const draft: OrderDraft = {
    id: `drf-${o.id}-${draftSeq}`,
    action_key: action.key,
    kind,
    ref,
    text,
    approval_id: `apr-ord-${String(draftSeq).padStart(3, "0")}`,
    created_at: new Date().toISOString(),
  };
  o.drafts = [...o.drafts, draft];
  return draft;
}

function advance(o: OrderDetail, ref: string, stage: OrderDetail["stage"], status: string) {
  o.previous_refs = [...o.previous_refs, o.ref];
  o.ref = ref;
  o.stage = stage;
  o.status = { label: status, tone: "warn" };
  o.next_step = "needs_you";
  o.updated_at = new Date().toISOString();
  o.stage_blocker = stageBlocker(o);
}

const dayIn = (days: number) => dayKey(Date.now() + days * DAY);

/** Quotation drafted from the AI analysis: the order moves to "Quotation sent" with the draft in Approvals. */
function draftQuotation(o: OrderDetail): OrderDraftResult {
  const action = findAction(o, "quotation_draft");
  const draft = newDraft(o, action, "quotation", action.draft_ref, `Quotation ${action.draft_ref} drafted · waiting in Approvals`);
  if (o.analysis.quotation) {
    o.value = o.analysis.quotation.total;
    o.value_estimated = false;
  }
  advance(o, action.draft_ref, "quotation_sent", "Draft in Approvals");
  o.ai_note = "Drafted by AI";
  o.dates = { ...o.dates, quote_sent_at: o.updated_at, quote_valid_until: dayIn(14), follow_up_due: new Date(Date.now() + 3 * DAY).toISOString() };
  return { order: o, draft };
}

/** PI drafted from the PO: the order moves to "PI issued" with the draft in Approvals. */
function draftPi(o: OrderDetail): OrderDraftResult {
  const action = findAction(o, "pi_draft");
  const draft = newDraft(o, action, "pi", action.draft_ref, `Proforma invoice ${action.draft_ref} drafted · waiting in Approvals`);
  advance(o, action.draft_ref, "pi_issued", "PI draft in Approvals");
  o.ai_note = null;
  o.dates = { ...o.dates, pi_issued_at: o.updated_at, pi_due: null, advance_due: dayIn(7) };
  return { order: o, draft };
}

const mock: OrdersApi = {
  list: (q) => {
    const all = store().map(toRow);
    const rows = filterOrders(all, q);
    return mockResponse({
      group_by: q.group_by,
      groups: groupOrders(rows, q.group_by, q.show_empty),
      total: rows.length,
      kpis: computeKpis(all, winRateFixture),
    });
  },
  get: async (id) => mockResponse(findOrder(id)),
  quotationDraft: async (id) => mockResponse(draftQuotation(findOrder(id))),
  piDraft: async (id) => mockResponse(draftPi(findOrder(id))),
  moveStage: async (id, stage) => {
    const o = findOrder(id);
    const reason = stageMoveRefusal(toRow(o), stage);
    if (reason) throw conflict(reason);
    if (stage === o.stage) return mockResponse({ order: o, draft: null });
    // Only the drafting stages are reachable by hand; stageMoveRefusal refuses "PO received".
    const res = stage === "quotation_sent" ? draftQuotation(o) : draftPi(o);
    return mockResponse({ order: res.order, draft: res.draft });
  },
  messageDraft: async (id, actionKey) => {
    const o = findOrder(id);
    const action = findAction(o, "message_draft", actionKey);
    const draft = newDraft(o, action, "message", null, action.done_text);
    o.status = { label: "Draft in Approvals", tone: "warn" };
    o.next_step = "needs_you";
    o.updated_at = new Date().toISOString();
    return mockResponse({ order: o, draft });
  },
  viewPreferences: () => mockResponse(readPrefs()),
  saveViewPreferences: (next) => {
    prefs = { ...next };
    writePrefs(prefs);
    return mockResponse(prefs);
  },
};

export const ordersApi = pickAdapter({ mock, http });

/* ---------------- query keys + hooks ---------------- */

export const ordersKeys = {
  all: ["orders"] as const,
  lists: () => [...ordersKeys.all, "list"] as const,
  list: (q: OrdersQuery) => [...ordersKeys.lists(), q] as const,
  detail: (id: string) => [...ordersKeys.all, "detail", id] as const,
  prefs: () => [...ordersKeys.all, "view-preferences"] as const,
};

export function useOrders(query: OrdersQuery, enabled = true) {
  return useQuery({ queryKey: ordersKeys.list(query), queryFn: () => ordersApi.list(query), placeholderData: keepPreviousData, enabled });
}

export function useOrder(id: string | null) {
  return useQuery({ queryKey: ordersKeys.detail(id ?? ""), queryFn: () => ordersApi.get(id as string), enabled: !!id });
}

export function useOrdersViewPreferences() {
  return useQuery({ queryKey: ordersKeys.prefs(), queryFn: ordersApi.viewPreferences, staleTime: Infinity });
}

export function useSaveOrdersViewPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ordersApi.saveViewPreferences,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ordersKeys.prefs() });
      const prev = qc.getQueryData<OrdersViewPreferences>(ordersKeys.prefs());
      qc.setQueryData(ordersKeys.prefs(), next);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(ordersKeys.prefs(), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ordersKeys.prefs() }),
  });
}

/**
 * Move an order to another stage from the board. The card moves at once in every cached list (optimistic);
 * if the server refuses, the lists go back to what they were. Settles by refetching lists, the order and the
 * Approvals count (the move may have created a draft).
 */
export function useMoveOrderStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: OrderStage }) => ordersApi.moveStage(id, stage),
    onMutate: async ({ id, stage }) => {
      await qc.cancelQueries({ queryKey: ordersKeys.lists() });
      const prev = qc.getQueriesData<OrdersBoard>({ queryKey: ordersKeys.lists() });
      for (const [key, data] of prev) {
        const q = key[2] as OrdersQuery | undefined;
        if (data) qc.setQueryData<OrdersBoard>(key, moveInBoard(data, id, stage, q?.show_empty));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSuccess: (res) => qc.setQueryData(ordersKeys.detail(res.order.id), res.order),
    onSettled: (_r, _e, v) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ordersKeys.lists() }),
        qc.invalidateQueries({ queryKey: ordersKeys.detail(v.id) }),
        qc.invalidateQueries({ queryKey: ["me"] }),
      ]),
  });
}

export type OrderActionRequest = { id: string; action: OrderAction };

/** Runs a draft action (quotation, PI or message). The result waits in Approvals. */
export function useOrderDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: OrderActionRequest): Promise<OrderDraftResult> => {
      if (action.kind === "quotation_draft") return ordersApi.quotationDraft(id);
      if (action.kind === "pi_draft") return ordersApi.piDraft(id);
      if (action.kind === "message_draft") return ordersApi.messageDraft(id, action.key);
      return Promise.reject(new Error(`${action.label} is a link, not a draft`));
    },
    onSuccess: (res) => {
      qc.setQueryData(ordersKeys.detail(res.order.id), res.order);
      return Promise.all([
        qc.invalidateQueries({ queryKey: ordersKeys.lists() }),
        qc.invalidateQueries({ queryKey: ordersKeys.detail(res.order.id) }),
        qc.invalidateQueries({ queryKey: ["me"] }),
      ]);
    },
  });
}
