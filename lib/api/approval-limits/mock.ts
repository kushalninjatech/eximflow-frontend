import { defineMockOp } from "@/lib/api/core/ops";
import { DAY, fromNow } from "@/lib/api/core/mock";
import { act, actorCan, audit, checkIfMatch, diffOf, onMockReset, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { ApprovalLimitsApi } from "./api";
import { validateLimits, type ApprovalLimits } from "./logic";

function fixture(): ApprovalLimits {
  return {
    role_limits: [
      { role: "admin", amount: "100000.00", currency: "USD" },
      { role: "sales", amount: "20000.00", currency: "USD" },
      { role: "operations", amount: "30000.00", currency: "USD" },
      { role: "purchasing", amount: "15000.00", currency: "USD" },
      { role: "finance", amount: "75000.00", currency: "USD" },
    ],
    margin_floor_pct: "8.00",
    payment_threshold: { amount: "50000.00", currency: "USD" },
    updated_at: fromNow(-14 * DAY),
    version: 3,
  };
}

let limits = fixture();
onMockReset(() => {
  limits = fixture();
});

export const approvalLimitsMock: ApprovalLimitsApi = {
  async get() {
    if (!actorCan("settings:manage") && !actorCan("finance:read")) requirePermission("settings:manage");
    return respond(limits);
  },
  set: (body, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      requirePermission("finance:write");
      checkIfMatch(limits.version, ifMatch);
      const errors = validateLimits(body);
      const [field] = Object.keys(errors);
      if (field) throw problem(422, errors[field], { code: "invalid", errors: [{ loc: ["body", ...field.split(".")], msg: errors[field] }] });
      const next: ApprovalLimits = {
        role_limits: (body.role_limits ?? []).map((l) => ({ role: l.role, amount: String(l.amount), currency: l.currency })),
        margin_floor_pct: body.margin_floor_pct == null || body.margin_floor_pct === "" ? null : String(body.margin_floor_pct),
        payment_threshold: body.payment_threshold ? { amount: String(body.payment_threshold.amount), currency: body.payment_threshold.currency } : null,
        updated_at: new Date().toISOString(),
        version: limits.version + 1,
      };
      const diffs = diffOf(
        { role_limits: limits.role_limits, margin_floor_pct: limits.margin_floor_pct, payment_threshold: limits.payment_threshold },
        { role_limits: next.role_limits, margin_floor_pct: next.margin_floor_pct, payment_threshold: next.payment_threshold },
        { role_limits: "Limits by role", margin_floor_pct: "Margin floor", payment_threshold: "Owner approves payments from" },
      );
      limits = next;
      audit({ subject_type: "approval_limits", subject_id: null, action: "update", summary: "Approval limits updated", diffs });
      return limits;
    }),
};

export function registerApprovalLimitsMockOps(): void {
  defineMockOp("get_approval_limits", () => approvalLimitsMock.get());
  defineMockOp("set_approval_limits", ({ body, ifMatch }) => approvalLimitsMock.set(body!, ifMatch ?? ""));
}
registerApprovalLimitsMockOps();
