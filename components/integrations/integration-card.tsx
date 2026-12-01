"use client";

import type { Integration } from "@/lib/api/integrations/legacy";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/use-now";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/primitives";
import { STATUS, cta, footerMeta } from "./view";
import type { IntegrationActions } from "./use-actions";

/** Neutral initials glyph. We never draw other companies' logos. */
export function Glyph({ initials, size = "md", dark }: { initials: string; size?: "md" | "lg"; dark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mono flex shrink-0 items-center justify-center font-semibold",
        size === "lg" ? "size-11 rounded-[10px] text-[13px]" : "size-[38px] rounded-[9px] text-[12px]",
        dark ? "bg-ink text-white" : "border border-hairline bg-canvas text-ink-2",
      )}
    >
      {initials}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block size-3 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

export function IntegrationCard({ i, delay, actions, onManage }: { i: Integration; delay: number; actions: IntegrationActions; onManage: (i: Integration) => void }) {
  const now = useNow(30_000);
  const connecting = actions.connecting.has(i.provider);
  const st = STATUS[connecting ? "connecting" : i.status];
  const c = cta(i, connecting);
  const onClick = () => {
    if (c.kind === "connect") actions.connect(i);
    else if (c.kind === "manage") onManage(i);
    else if (c.kind === "waitlist") actions.joinWaitlist(i);
  };

  return (
    <article className="lift flex animate-up flex-col gap-3 rounded-card border border-hairline bg-white p-4" style={{ animationDelay: `${delay}s` }} aria-labelledby={`int-${i.provider}`} aria-busy={connecting}>
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Glyph initials={i.initials} />
          <div className="min-w-0">
            <h2 id={`int-${i.provider}`} className="m-0 text-[14px] font-semibold">{i.name}</h2>
            <div className="text-[12px] text-ink-4">{i.via}</div>
          </div>
        </div>
        <Pill tone={st.tone} className="whitespace-nowrap">{st.label}</Pill>
      </div>
      <p className="m-0 text-[13px] leading-normal text-ink-3">{i.description}</p>
      {i.status === "needs_attention" && i.error && !connecting && (
        <p role="note" className="m-0 rounded-[8px] bg-warn-tint px-2.5 py-1.5 text-[12.5px] text-warn-ink">{i.error.message}</p>
      )}
      <div className="flex flex-wrap gap-1.5" aria-label="Used by">
        {i.used_by.map((u) => (
          <span key={u} className="rounded-[10px] bg-canvas px-2 py-0.5 text-[11.5px] text-ink-2">{u}</span>
        ))}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-canvas pt-2.5 text-[12.5px]">
        <span className="mono min-w-0 truncate text-ink-4" suppressHydrationWarning>{footerMeta(i, now)}</span>
        <Button
          variant={c.primary ? "primary" : "secondary"}
          size="sm"
          className="h-[30px] px-3 max-md:h-11"
          disabled={c.kind === "none"}
          onClick={onClick}
          aria-label={c.kind === "none" ? undefined : `${c.label} ${i.name}`}
        >
          {connecting && <Spinner />}
          {c.label}
        </Button>
      </div>
    </article>
  );
}
