/** Autonomy level per automation × action type (backend brief §10). */
export type AutonomyLevel = "always_ask" | "ask_if_unsure" | "act_then_tell";

export type AutomationStatus = "running" | "idle" | "waiting" | "paused";

/**
 * A per-action-type rule inside one automation.
 * `level: null` means the rule follows the automation's level.
 * `never_automatic` rules are locked to `always_ask` whatever the policy (brief §10).
 */
export interface ActionRule {
  action_type: string;
  label: string;
  level: AutonomyLevel | null;
  never_automatic: boolean;
  /** Which never-automatic class this falls under, e.g. "First contact with a new recipient". */
  never_reason?: string;
}

/** Earned autonomy: suggest raising a level after N approvals without edits. Never auto-raised. */
export interface AutonomySuggestion {
  id: string;
  action_type: string;
  text: string;
  evidence: string;
  from_level: AutonomyLevel;
  to_level: AutonomyLevel;
}

export interface Automation {
  key: string;
  name: string;
  job: string;
  status: AutomationStatus;
  paused: boolean;
  level: AutonomyLevel;
  stats: {
    today: { count: number; unit?: string };
    /** 0..1, null when it does not apply */
    accuracy: number | null;
    /** share of reviewed drafts approved without edits, 0..1 */
    approved_as_is: number | null;
  };
  skills: string[];
  rules: ActionRule[];
  suggestion: AutonomySuggestion | null;
}

export type LearnedStatus = "proposed" | "confirmed" | "rejected";

/** A proposed memory item. Not used in drafts until a person confirms it (brief §11). */
export interface LearnedFact {
  id: string;
  text: string;
  source: string;
  status: LearnedStatus;
}

export interface AutomationsKpis {
  tasks_today: number;
  tasks_without_you: number;
  auto_accuracy: number;
  fields_checked: number;
  approved_without_edits: number;
  hours_saved_week: number;
}

export interface NeverAutomaticAction {
  key: string;
  label: string;
  detail: string;
}

export interface AutomationsOverview {
  kpis: AutomationsKpis;
  learned: LearnedFact[];
  automations: Automation[];
  never_automatic: NeverAutomaticAction[];
}

/** Body of `PUT /automations/{key}/policy`. */
export interface PolicyChange {
  /** Omit to change the automation's own level / pause state. */
  action_type?: string;
  /** New level. For an action rule, `null` makes it follow the automation again. */
  level?: AutonomyLevel | null;
  paused?: boolean;
  /** Dismiss the earned-autonomy suggestion for `action_type` without changing the level. */
  dismiss_suggestion?: boolean;
}
