/**
 * Shipment risk, ported from the backend (`app/services/shipments/risk.py`). The server computes it after every
 * change; the mock adapter runs the same rules so the demo's risk moves when a cut-off passes or a task is done.
 *
 * | Signal | Blocking | Watch |
 * |---|---|---|
 * | open blocking document mismatches | any | |
 * | payment overdue | yes | |
 * | cut-off not done | passed, or < 24 h away | < 72 h away |
 * | no confirmed booking before ETD (operations still planning) | ETD passed or < 3 days | < 7 days |
 * | overdue open tasks | | any |
 * | arrival later than the first tracked ETA | | >= 24 h |
 */
import type { CutoffKind, OpsState, RiskLevel, RiskReason, ShipmentStatus } from "../types";
import { BEFORE_SAILING_OPS } from "./tracks";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const CUTOFF_BLOCKING_MS = 24 * HOUR;
export const CUTOFF_WATCH_MS = 72 * HOUR;
export const BOOKING_BLOCKING_MS = 3 * DAY;
export const BOOKING_WATCH_MS = 7 * DAY;
export const TRACKING_DELAY_WATCH_HOURS = 24;

export const CUTOFF_LABELS: Record<CutoffKind, string> = {
  si: "SI cut-off",
  vgm: "VGM cut-off",
  dg: "DG cut-off",
  cy: "Gate-in cut-off",
  doc: "Documents cut-off",
};

export const RISK_ORDER: readonly RiskLevel[] = ["blocking", "watch", "on_track"];

export interface RiskInputs {
  now: number;
  ops: OpsState;
  status: ShipmentStatus;
  etd: string | null;
  has_confirmed_booking: boolean;
  cutoffs: readonly { kind: CutoffKind; at: string; done: boolean }[];
  overdue_tasks: number;
  open_blocking_discrepancies: number;
  payment_overdue: boolean;
  tracking_delay_hours: number;
}

export interface RiskAssessment {
  level: RiskLevel;
  reasons: RiskReason[];
}

const hoursLeft = (ms: number) => Math.max(1, Math.ceil(ms / HOUR));
const daysLeft = (ms: number) => Math.max(1, Math.ceil(ms / DAY));
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function assessRisk(i: RiskInputs): RiskAssessment {
  if (i.status === "closed" || i.status === "cancelled") return { level: "on_track", reasons: [] };
  const reasons: RiskReason[] = [];
  if (i.open_blocking_discrepancies > 0) {
    const n = i.open_blocking_discrepancies;
    reasons.push({ code: "blocking_discrepancies", severity: "blocking", message: `${n} blocking document ${plural(n, "mismatch", "mismatches")} open`, data: { count: n } });
  }
  if (i.payment_overdue) reasons.push({ code: "payment_overdue", severity: "blocking", message: "Payment is overdue" });
  if (BEFORE_SAILING_OPS.has(i.ops)) {
    for (const c of i.cutoffs) {
      if (c.done) continue;
      const label = CUTOFF_LABELS[c.kind];
      const left = Date.parse(c.at) - i.now;
      const data = { kind: c.kind, at: c.at };
      if (left <= 0) reasons.push({ code: "cutoff_passed", severity: "blocking", message: `${label} passed without being done`, data });
      else if (left < CUTOFF_BLOCKING_MS) reasons.push({ code: "cutoff_imminent", severity: "blocking", message: `${label} in ${hoursLeft(left)} h`, data });
      else if (left < CUTOFF_WATCH_MS) reasons.push({ code: "cutoff_soon", severity: "watch", message: `${label} in ${hoursLeft(left)} h`, data });
    }
  }
  if (i.ops === "planning" && !i.has_confirmed_booking && i.etd) {
    const left = Date.parse(i.etd) - i.now;
    if (left <= 0) reasons.push({ code: "no_booking_etd_passed", severity: "blocking", message: "No confirmed booking and the planned ETD has passed" });
    else if (left < BOOKING_WATCH_MS) {
      const d = daysLeft(left);
      reasons.push({ code: "no_booking_near_etd", severity: left < BOOKING_BLOCKING_MS ? "blocking" : "watch", message: `No confirmed booking and ETD is in ${d} ${plural(d, "day", "days")}` });
    }
  }
  if (i.tracking_delay_hours >= TRACKING_DELAY_WATCH_HOURS) {
    reasons.push({ code: "eta_delayed", severity: "watch", message: `Arrival is ${i.tracking_delay_hours} h later than first planned`, data: { hours: i.tracking_delay_hours } });
  }
  if (i.overdue_tasks > 0) {
    const n = i.overdue_tasks;
    reasons.push({ code: "overdue_tasks", severity: "watch", message: `${n} overdue ${plural(n, "task", "tasks")}`, data: { count: n } });
  }
  // Stable sort by severity, worst first.
  const ordered = reasons.map((r, idx) => ({ r, idx })).sort((a, b) => RISK_ORDER.indexOf(a.r.severity) - RISK_ORDER.indexOf(b.r.severity) || a.idx - b.idx).map((x) => x.r);
  return { level: ordered[0]?.severity ?? "on_track", reasons: ordered };
}
