"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import { errorMessage } from "@/lib/api/core";
import { useLaneSuggestions, type LaneSuggestion } from "@/lib/api/onboarding/legacy";
import { useTenant, useUpdateTenant } from "@/lib/api/settings";
import { cn } from "@/lib/cn";
import { IconCheck } from "@/components/ui/icons";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { StepHeading } from "./step-heading";
import type { StepHandle } from "./steps";

export function LanesStep({ ref }: { ref?: Ref<StepHandle> }) {
  const lanes = useLaneSuggestions();
  const tenant = useTenant();

  return (
    <section className="flex animate-up flex-col gap-[18px]">
      <StepHeading title="Pick rule packs for your lanes">
        Rule packs decide which documents each shipment needs. We suggested these from your imported shipments.
      </StepHeading>
      {lanes.isError ? (
        <ErrorState error={lanes.error} onRetry={() => lanes.refetch()} />
      ) : !lanes.data || !tenant.data ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[92px]" />
          ))}
        </div>
      ) : lanes.data.length === 0 ? (
        <EmptyState title="No suggestions yet">Import a few past shipments and we’ll suggest rule packs for your lanes.</EmptyState>
      ) : (
        <LanePicker ref={ref} lanes={lanes.data} initial={tenant.data.trade_lanes} />
      )}
    </section>
  );
}

function LanePicker({ ref, lanes, initial }: { ref?: Ref<StepHandle>; lanes: LaneSuggestion[]; initial: string[] }) {
  const [picked, setPicked] = useState<string[]>(() => initial.filter((id) => lanes.some((l) => l.id === id)));
  const [error, setError] = useState<string | null>(null);
  const save = useUpdateTenant();
  const toast = useToast();

  useImperativeHandle(ref, () => ({
    submit: async () => {
      if (picked.length === 0) {
        setError("Pick at least one lane, or skip this step for now.");
        return false;
      }
      setError(null);
      try {
        await save.mutateAsync({ trade_lanes: picked });
        return true;
      } catch (e) {
        toast(errorMessage(e), { tone: "block" });
        return false;
      }
    },
  }));

  return (
    <>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3 p-0" aria-label="Suggested rule packs">
        {lanes.map((l) => {
          const on = picked.includes(l.id);
          return (
            <li key={l.id} className="flex">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setError(null);
                  setPicked((p) => (on ? p.filter((x) => x !== l.id) : [...p, l.id]));
                }}
                className={cn(
                  "press lift flex w-full flex-col gap-1.5 rounded-card border-[1.5px] px-4 py-3.5 text-left",
                  on ? "border-action bg-[#f1f8fd]" : "border-hairline bg-white",
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold">{l.name}</span>
                  <span
                    aria-hidden="true"
                    className={cn("flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] text-white", on ? "border-action bg-action" : "border-ink-6 bg-white")}
                  >
                    {on && <IconCheck size={11} strokeWidth={3} />}
                  </span>
                </span>
                <span className="text-[12.5px] text-ink-4">{l.documents}</span>
                <span className="text-[11.5px] text-[#0b6577]">{l.reason}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-[12.5px] text-ink-4" aria-live="polite">
        {picked.length} of {lanes.length} selected
      </p>
      {error && (
        <p role="alert" className="m-0 text-[13px] text-block-ink">
          {error}
        </p>
      )}
    </>
  );
}
