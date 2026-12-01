"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A catalogue group: heading, one-line purpose, specimens in a responsive grid. */
export function Section({ id, title, description, children, className }: { id: string; title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-b border-hairline py-10 first:pt-6 last:border-0">
      <header className="mb-5 flex flex-col gap-1">
        <h2 id={`${id}-h`} className="m-0 text-title text-ink">
          {title}
        </h2>
        {description && <p className="m-0 max-w-2xl text-body text-ink-4">{description}</p>}
      </header>
      <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3", className)}>{children}</div>
    </section>
  );
}

/** One component (or one state family) on a panel, labelled. */
export function Specimen({ title, note, children, wide, className, id }: { title: string; note?: string; children: ReactNode; wide?: boolean; className?: string; id?: string }) {
  return (
    <div id={id} className={cn("flex min-w-0 flex-col rounded-card border border-hairline bg-panel shadow-raise", wide && "lg:col-span-2 2xl:col-span-3")}>
      <div className="flex items-baseline justify-between gap-3 border-b border-hairline px-4 py-2.5">
        <h3 className="m-0 text-[13px] font-semibold text-ink-2">{title}</h3>
        {note && <span className="truncate text-[12px] text-ink-5">{note}</span>}
      </div>
      <div className={cn("flex min-w-0 flex-1 flex-col gap-4 p-4", className)}>{children}</div>
    </div>
  );
}

/** A labelled row of states inside a specimen. */
export function Row({ label, children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {label && <div className="eyebrow">{label}</div>}
      <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>{children}</div>
    </div>
  );
}
