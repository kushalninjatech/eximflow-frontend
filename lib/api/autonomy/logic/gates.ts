/**
 * Autonomy gates (ADR 0210 §5.1): raising a level above "Always ask" needs measured evidence in this workspace.
 * `PUT /automations/{key}/policy` refuses with 409 `autonomy_gate_not_met` unless the gate passes; an action ×
 * recipient class with no gate can never be raised. Lowering is always allowed.
 */
import { gateFor, type ActionType, type AutonomyLevel, type Gate, type RecipientClass } from "../catalogue";
import { compareDecimal } from "./decimal";
import { isMoreAutonomous, policyViolation } from "./policy";
import type { GateEvidence } from "../types";

export type GateCheckKey = "samples" | "lower_bound" | "critical" | "golden";

export interface GateCheck {
  key: GateCheckKey;
  ok: boolean;
  /** Measured value, for "27/30 samples" or "lower bound 0.96 ≥ 0.95". */
  value: string | number | null;
  need: string | number;
}

export interface GateResult {
  gate: Gate | null;
  checks: GateCheck[];
  passes: boolean;
  /** Share of the sample target reached, 0..1, for a progress ring. */
  progress: number;
}

export function evaluateGate(gate: Gate | null, e: GateEvidence): GateResult {
  if (!gate) return { gate: null, checks: [], passes: false, progress: 0 };
  const checks: GateCheck[] = [
    { key: "samples", ok: e.samples >= gate.minSamples, value: e.samples, need: gate.minSamples },
    { key: "lower_bound", ok: e.lower_bound !== null && compareDecimal(e.lower_bound, gate.minLowerBound) >= 0, value: e.lower_bound, need: gate.minLowerBound },
    { key: "critical", ok: e.critical_errors === 0, value: e.critical_errors, need: 0 },
    { key: "golden", ok: e.golden_pass5 !== null && compareDecimal(e.golden_pass5, gate.minGolden) >= 0, value: e.golden_pass5, need: gate.minGolden },
  ];
  return { gate, checks, passes: checks.every((c) => c.ok), progress: Math.min(1, gate.minSamples ? e.samples / gate.minSamples : 1) };
}

export type RaiseRefusal = "never_automatic" | "sensitive_recipient" | "no_gate" | "above_gate" | "gate_not_met";

/**
 * Why `to` can't be set for this action × class (null when it can). Lowering, or staying, is always allowed.
 * `evidence` null means "not measured", which fails any gate.
 */
export function raiseRefusal(action: ActionType, recipientClass: RecipientClass, from: AutonomyLevel, to: AutonomyLevel, evidence: GateEvidence | null): RaiseRefusal | null {
  if (!isMoreAutonomous(to, from)) return null;
  const violation = policyViolation(action, recipientClass, to);
  if (violation) return violation;
  const gate = gateFor(action, recipientClass);
  if (!gate) return "no_gate";
  if (isMoreAutonomous(to, gate.maxLevel)) return "above_gate";
  if (!evidence || !evaluateGate(gate, evidence).passes) return "gate_not_met";
  return null;
}

/** The highest level a person may set now (always_ask when the gate isn't met). */
export function highestAllowed(action: ActionType, recipientClass: RecipientClass, evidence: GateEvidence | null): AutonomyLevel {
  for (const level of ["act_then_tell", "ask_if_unsure"] as const) {
    if (raiseRefusal(action, recipientClass, "always_ask", level, evidence) === null) return level;
  }
  return "always_ask";
}
