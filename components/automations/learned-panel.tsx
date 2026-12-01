"use client";

import { useDecideLearned, type LearnedFact } from "@/lib/api/automations/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function learnedTitle(open: number): string {
  if (open === 0) return "Nothing new to review this week";
  return `${open} ${open === 1 ? "thing" : "things"} learned this week`;
}

/** "Learned this week": proposed memories that change nothing until a person accepts them. */
export function LearnedPanel({ items }: { items: LearnedFact[] }) {
  const toast = useToast();
  const decide = useDecideLearned();
  const open = items.filter((m) => m.status === "proposed").length;

  const act = (m: LearnedFact, decision: "confirm" | "reject") =>
    decide.mutate(
      { id: m.id, decision },
      {
        onSuccess: () => toast(decision === "confirm" ? "Remembered. Used in drafts from now on" : "Dismissed", { tone: decision === "confirm" ? "ok" : "info" }),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  return (
    <section aria-label="Learned this week" className="animate-up rounded-card bg-ai-full p-px">
      <div className="flex flex-col gap-2.5 rounded-[11px] bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-[14px] font-semibold">{learnedTitle(open)}</h2>
          <span className="text-[12.5px] text-ink-4 max-md:hidden">From your edits and replies · nothing changes until you accept</span>
        </div>
        {items.length === 0 && <p className="m-0 text-[13px] text-ink-4">When you correct the same thing a few times, it shows up here to confirm.</p>}
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {items.map((m) => (
            <li
              key={m.id}
              className={cn("flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 rounded-[9px] bg-subtle px-3 py-2.5", m.status === "rejected" && "opacity-60")}
            >
              <span className="min-w-0 flex-[1_1_320px]">
                <span className="text-[13.5px]">{m.text}</span>
                <span className="mt-0.5 block text-[12px] text-ink-4">{m.source}</span>
              </span>
              {m.status === "proposed" ? (
                <span className="flex gap-1.5">
                  <Button variant="primary" size="sm" className="max-md:h-11" onClick={() => act(m, "confirm")} aria-label={`Remember: ${m.text}`}>Remember</Button>
                  <Button variant="secondary" size="sm" className="max-md:h-11" onClick={() => act(m, "reject")} aria-label={`Dismiss: ${m.text}`}>Dismiss</Button>
                </span>
              ) : (
                <span className={cn("text-[12.5px] font-medium", m.status === "confirmed" ? "text-ok-ink" : "text-ink-4")} role="status">
                  {m.status === "confirmed" ? "✓ Remembered" : "Dismissed"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
