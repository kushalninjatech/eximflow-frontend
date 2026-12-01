"use client";

import type { Approval } from "@/lib/api/approvals/legacy";
import { cn } from "@/lib/cn";
import { toneDot } from "@/lib/tone";
import { Skeleton } from "@/components/ui/primitives";
import { expiryClass, shortDuration } from "./format";

export function ApprovalQueue({
  items,
  loading,
  selectedId,
  now,
  onPick,
}: {
  items: Approval[];
  loading: boolean;
  selectedId: string | null;
  now: number;
  onPick: (id: string) => void;
}) {
  return (
    <section aria-label="Queue" className="flex min-w-0 flex-col gap-1.5 border-b border-line-soft bg-sunken p-2.5 shell:w-[320px] shell:flex-none shell:border-b-0 shell:border-r min-[1280px]:w-[360px]">
      {loading ? (
        [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[86px] rounded-[10px]" />)
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {items.map((a, i) => {
            const on = a.id === selectedId;
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onPick(a.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "flex w-full animate-up flex-col gap-[7px] rounded-[10px] border px-3.5 py-3 text-left transition-[background-color,border-color,box-shadow]",
                    on ? "border-ink-6 bg-white shadow-[0_4px_14px_-6px_rgb(24_24_27/0.15)]" : "border-transparent hover:bg-subtle",
                  )}
                  style={{ animationDelay: `${i * 0.05}s` }}
                >
                  <span className="flex w-full justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", toneDot[a.tone])} />
                      <span className="truncate font-medium text-ink">{a.title}</span>
                    </span>
                    <span className={cn("mono shrink-0 text-[11.5px]", expiryClass(a.tone))} suppressHydrationWarning>
                      <span className="sr-only">Expires in </span>
                      {shortDuration(Date.parse(a.expires_at) - now)}
                    </span>
                  </span>
                  <span className="truncate pl-4 text-[12.5px] text-ink-4">
                    {a.target.name} · <span className="mono">{a.shipment_ref}</span>
                  </span>
                  <span className="pl-4 text-[12px] text-ink-4">AI suggestion · {Math.round(a.confidence * 100)}% confident</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
