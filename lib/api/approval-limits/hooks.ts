"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { useSetupMutation } from "@/lib/api/setup/query";
import { approvalLimitsApi } from "./index";
import type { ApprovalLimits, ApprovalLimitsUpdate } from "./logic";

export const approvalLimitKeys = { detail: () => opKey("get_approval_limits") };

export function useApprovalLimits(options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: approvalLimitKeys.detail(), queryFn: () => approvalLimitsApi().get(), enabled: options.enabled });
}

/** Save the whole settings object against the version the screen loaded. */
export function useSetApprovalLimits() {
  return useSetupMutation({
    mutationFn: ({ current, next }: { current: Pick<ApprovalLimits, "version">; next: ApprovalLimitsUpdate }) => approvalLimitsApi().set(next, etagFor(current.version)),
    optimistic: [
      {
        key: approvalLimitKeys.detail(),
        update: (old, { next }) =>
          old
            ? ({
                ...(old as ApprovalLimits),
                role_limits: (next.role_limits ?? []).map((l) => ({ ...l, amount: String(l.amount) })),
                margin_floor_pct: next.margin_floor_pct == null ? null : String(next.margin_floor_pct),
                payment_threshold: next.payment_threshold ? { amount: String(next.payment_threshold.amount), currency: next.payment_threshold.currency } : null,
              } as ApprovalLimits)
            : old,
      },
    ],
    invalidate: () => [approvalLimitKeys.detail(), ["audit"]],
  });
}
