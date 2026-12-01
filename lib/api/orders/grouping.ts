import { DAY } from "@/lib/api/core/mock";
import { sumMoneyByCurrency } from "./decimal";
import type { OrderGroup, OrderRow, OrdersBoard, OrdersGroupBy, OrdersKpis, OrdersQuery } from "./types";

export const STAGE_ORDER = [
  { key: "requirement", label: "Requirements" },
  { key: "quotation_sent", label: "Quotation sent" },
  { key: "po_received", label: "PO received" },
  { key: "pi_issued", label: "PI issued" },
] as const;

export const NEXT_STEP_ORDER = [
  { key: "needs_you", label: "Needs you" },
  { key: "waiting_on_buyer", label: "Waiting on buyer" },
  { key: "on_track", label: "On track" },
] as const;

export const CHANNEL_ORDER = [
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
] as const;

export const GROUP_DEFS: Record<OrdersGroupBy, { label: string; order: readonly { key: string; label: string }[]; key: (r: OrderRow) => string }> = {
  stage: { label: "Stage", order: STAGE_ORDER, key: (r) => r.stage },
  next_step: { label: "Next step", order: NEXT_STEP_ORDER, key: (r) => r.next_step },
  channel: { label: "Channel", order: CHANNEL_ORDER, key: (r) => r.channel },
};

/** Apply `view`, `channel` and `q` filters. */
export function filterOrders(rows: OrderRow[], query: Pick<OrdersQuery, "view" | "channel" | "q">): OrderRow[] {
  const q = query.q?.trim().toLowerCase();
  return rows.filter((r) => {
    if (query.view !== "all" && r.next_step !== query.view) return false;
    if (query.channel && r.channel !== query.channel) return false;
    if (q) {
      const hay = [r.ref, ...r.previous_refs, r.customer, r.product].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Group rows for the List and Board layouts: fixed group order, count and exact
 * per-currency value sums per group. Empty groups are dropped unless `showEmpty`.
 */
export function groupOrders(rows: OrderRow[], groupBy: OrdersGroupBy, showEmpty = false): OrderGroup[] {
  const def = GROUP_DEFS[groupBy];
  const groups = def.order.map(({ key, label }) => {
    const items = rows.filter((r) => def.key(r) === key);
    return {
      key,
      label,
      count: items.length,
      sums: sumMoneyByCurrency(items.map((r) => r.value)),
      sum_estimated: items.some((r) => r.value_estimated),
      items,
    };
  });
  return showEmpty ? groups : groups.filter((g) => g.count > 0);
}

/** KPI strip over all orders (not the filtered set). */
export function computeKpis(rows: OrderRow[], winRate: OrdersKpis["win_rate_90d"], now = Date.now()): OrdersKpis {
  const reqs = rows.filter((r) => r.stage === "requirement");
  const quotes = rows.filter((r) => r.stage === "quotation_sent");
  const pos = rows.filter((r) => r.stage === "po_received");
  const oldestPo = pos.reduce<string | null>((min, r) => (min === null || r.updated_at < min ? r.updated_at : min), null);
  return {
    open_requirements: {
      count: reqs.length,
      read_by_ai_today: reqs.filter((r) => r.ai_note !== null && now - Date.parse(r.updated_at) < DAY).length,
    },
    quotes_out: {
      count: quotes.length,
      value: sumMoneyByCurrency(quotes.map((r) => r.value)),
      viewed_by_buyer: quotes.filter((r) => r.status.label === "Viewed by buyer").length,
    },
    win_rate_90d: winRate,
    pos_waiting_for_pi: { count: pos.length, oldest_at: oldestPo },
  };
}

/** The board with one order moved to `stage` and the groups (counts, sums) recomputed: the optimistic cache update. */
export function moveInBoard(board: OrdersBoard, id: string, stage: OrderRow["stage"], showEmpty = false): OrdersBoard {
  const rows = board.groups.flatMap((g) => g.items);
  if (!rows.some((r) => r.id === id)) return board;
  const next = rows.map((r) => (r.id === id ? { ...r, stage } : r));
  return { ...board, groups: groupOrders(next, board.group_by, showEmpty) };
}
