"use client";

// The card every shipment tab is built from: a title row (title, count, actions) over hairline-separated content.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui";
import { ErrorPanel } from "@/components/patterns";

export function Section({ title, count, actions, children, className, bodyClassName, id, description, tone }: { title: ReactNode; count?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; id?: string; description?: ReactNode; tone?: "ai" }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={cn("min-w-0 rounded-card border border-hairline bg-panel shadow-raise", tone === "ai" && "ring-ai", className)}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-hairline px-4 py-3 md:px-5">
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="m-0 flex items-baseline gap-2 text-[14px] font-semibold text-ink">
            {title}
            {count !== undefined && count !== null && <span className="mono text-[12px] font-normal text-ink-4">{count}</span>}
          </h2>
          {description && <p className="m-0 mt-0.5 text-[12.5px] text-ink-4">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("px-4 py-3.5 md:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Loading / error states inside a section body. */
export function SectionState({ loading, error, onRetry, rows = 3 }: { loading?: boolean; error?: unknown; onRetry?: () => void; rows?: number }) {
  if (error) return <ErrorPanel error={error} onRetry={onRetry} compact />;
  if (!loading) return null;
  return (
    <div className="flex flex-col gap-3 py-1" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="ms-auto h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

/** A screen-reader heading for the tab (the page's h1 is the shipment reference). */
export function TabTitle({ children, screen }: { children: ReactNode; screen: string }) {
  return (
    <h2 className="sr-only" data-screen={screen}>
      {children}
    </h2>
  );
}
