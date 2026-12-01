"use client";

import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api/core";
import { APPROVAL_KINDS, roleInfo, useApprovalLimits, useSaveApprovalLimits, useTenant, type ApprovalKind, type ApprovalLimit, type RoleKey } from "@/lib/api/settings";
import { limitAmountSchema, normaliseAmount } from "@/lib/api/settings/validation";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SaveBar, SectionHead, inputClass } from "./form";

interface Row {
  role: RoleKey;
  kinds: ApprovalKind[];
  amount: string;
}

const toRows = (limits: ApprovalLimit[]): Row[] => limits.map((l) => ({ role: l.role, kinds: [...l.kinds], amount: l.max_value ? l.max_value.amount.replace(/\.0+$/, "") : "" }));

export function LimitsTab() {
  const limits = useApprovalLimits();
  const tenant = useTenant();

  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead
        title="Approval limits"
        description="What each role can approve on its own, and up to what value. Anything above the limit goes to an Owner."
      />
      {limits.isError ? (
        <ErrorState error={limits.error} onRetry={() => limits.refetch()} />
      ) : !limits.data || !tenant.data ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : (
        <LimitsForm key={limits.dataUpdatedAt} limits={limits.data} currency={tenant.data.base_currency} />
      )}
    </section>
  );
}

function LimitsForm({ limits, currency }: { limits: ApprovalLimit[]; currency: string }) {
  const toast = useToast();
  const save = useSaveApprovalLimits();
  const initial = toRows(limits);
  const [rows, setRows] = useState<Row[]>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  const update = (role: RoleKey, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.role === role ? { ...r, ...patch } : r)));
    setErrors((e) => {
      if (!(role in e)) return e;
      const next = { ...e };
      delete next[role];
      return next;
    });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    for (const r of rows) {
      const res = limitAmountSchema.safeParse(r.amount);
      if (!res.success) next[r.role] = res.error.issues[0].message;
    }
    setErrors(next);
    if (Object.keys(next).length) {
      toast("Check the highlighted limits", { tone: "block" });
      return;
    }
    const body: ApprovalLimit[] = rows.map((r) => ({
      role: r.role,
      kinds: APPROVAL_KINDS.map((k) => k.key).filter((k) => r.kinds.includes(k)),
      max_value: r.role === "owner" || r.amount.trim() === "" || r.kinds.length === 0 ? null : { amount: normaliseAmount(r.amount), currency },
    }));
    save.mutate(body, {
      onSuccess: () => toast("Approval limits saved"),
      onError: (err) => toast(errorMessage(err), { tone: "block" }),
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-card border border-hairline">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_220px] gap-4 bg-subtle px-4 py-2.5 text-[12px] text-ink-4 max-md:hidden">
          <span>Role</span>
          <span>Can approve</span>
          <span>Up to (per item)</span>
        </div>
        <ul className="m-0 list-none p-0">
          {rows.map((r) => {
            const info = roleInfo(r.role);
            const owner = r.role === "owner";
            const noKinds = r.kinds.length === 0;
            const inputId = `limit-${r.role}`;
            const valid = !errors[r.role] && r.amount.trim() !== "" && limitAmountSchema.safeParse(r.amount).success;
            return (
              <li key={r.role} className="grid grid-cols-1 gap-3 border-t border-canvas px-4 py-3.5 first:border-t-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_220px] md:items-center md:gap-4">
                <span className="min-w-0">
                  <span className="block font-medium">{info.label}</span>
                  <span className="block text-[12.5px] text-ink-4">{info.can}</span>
                </span>
                <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0" disabled={owner}>
                  <legend className="sr-only">What {info.label} can approve</legend>
                  {APPROVAL_KINDS.map((k) => {
                    const on = r.kinds.includes(k.key);
                    return (
                      <label
                        key={k.key}
                        className={cn(
                          "press inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] md:h-7",
                          on ? "border-action bg-action-tint text-action" : "border-control bg-white text-ink-3 hover:bg-subtle",
                          owner && "cursor-default opacity-80",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-3.5 accent-action"
                          checked={on}
                          onChange={(e) => update(r.role, { kinds: e.target.checked ? [...r.kinds, k.key] : r.kinds.filter((x) => x !== k.key) })}
                        />
                        {k.label}
                      </label>
                    );
                  })}
                </fieldset>
                <div className="flex min-w-0 flex-col gap-1">
                  <label htmlFor={inputId} className="text-[12px] text-ink-4 md:sr-only">
                    {info.label} limit ({currency})
                  </label>
                  {owner ? (
                    <span className="text-[13px] text-ink-3">No limit</span>
                  ) : (
                    <div className="relative">
                      <span className="mono pointer-events-none absolute inset-y-0 left-3 flex items-center text-[12px] text-ink-4">{currency}</span>
                      <input
                        id={inputId}
                        inputMode="decimal"
                        disabled={noKinds}
                        aria-invalid={errors[r.role] ? true : undefined}
                        aria-describedby={`${inputId}-msg`}
                        value={noKinds ? "" : r.amount}
                        placeholder={noKinds ? "Approves nothing" : "No limit"}
                        onChange={(e) => update(r.role, { amount: e.target.value })}
                        className={cn(inputClass, "mono pl-12 text-right")}
                      />
                    </div>
                  )}
                  {!owner && (
                    <span id={`${inputId}-msg`} className={cn("text-[12px]", errors[r.role] ? "text-block-ink" : "text-ink-4")}>
                      {errors[r.role] ?? (noKinds ? "Read only" : valid ? `Up to ${formatMoney({ amount: normaliseAmount(r.amount), currency })}` : "Leave empty for no limit")}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <SaveBar dirty={dirty} saving={save.isPending} onReset={() => { setRows(initial); setErrors({}); }} label="Save limits" />
    </form>
  );
}
