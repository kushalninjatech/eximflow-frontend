import type { Money, Tone } from "@/lib/api/core/types";

export type ShipmentStage =
  | "booking"
  | "booked"
  | "docs_pending"
  | "mismatch"
  | "at_sea"
  | "arriving"
  | "delivered";

/** 0 = not started · 1 = awaited · 2 = verified · 3 = mismatch */
export type DocPip = 0 | 1 | 2 | 3;

export interface ShipmentRow {
  id: string;
  ref: string;
  customer: string;
  cargo: string;
  cargo_tag: string;
  pol: string;
  pod: string;
  /** 0..1 voyage progress */
  progress: number;
  stage: ShipmentStage;
  stage_label: string;
  stage_tone: Tone;
  next_deadline: { label: string; at: string; tone: Tone };
  doc_pips: DocPip[];
  docs_done: number;
  docs_total: number;
  waiting_on: string;
  owner_initials: string;
}

export interface Cutoff {
  what: string;
  shipment_ref: string;
  shipment_id: string;
  carrier?: string;
  at: string;
}

export type OperationsView = "attention" | "cutoff_48h" | "at_sea" | "awaiting_payment" | "all";

export interface OperationsSummary {
  overnight: { tasks_done: number; decisions_pending: number };
  next_cutoff: Cutoff;
  upcoming_cutoffs: Cutoff[];
  documents: { ready_pct: number; blocking: number; awaited: number; verified: number };
  money: {
    in_motion: Money;
    this_week: Money;
    weekly_trend: number[];
    overdue_count: number;
    overdue: Money;
    incentives_due: Money;
  };
  ai: { automations_on: number; recent: { text: string; at: string }[] };
  views: { key: OperationsView; label: string; count: number }[];
}

/** Views of the shipments block on Operations. */
export type OperationsLayout = "list" | "board" | "timeline";

export interface OperationsViewPreference {
  layout: OperationsLayout;
}
