"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useT } from "./i18n";

/**
 * Page chrome inside the shell. Every screen renders exactly one:
 *   <PageHeader title="Shipments" meta="38 active" actions={…} />
 *   <PageBody>…</PageBody>
 */
export function PageHeader({
  title,
  meta,
  crumbs,
  actions,
  className,
}: {
  title?: ReactNode;
  meta?: ReactNode;
  /** Breadcrumb trail; the last crumb is the current page. */
  crumbs?: { label: ReactNode; href?: string; mono?: boolean }[];
  actions?: ReactNode;
  className?: string;
}) {
  const t = useT("shell");
  return (
    <header className={cn("flex min-h-[52px] flex-wrap items-center justify-between gap-3 border-b border-line-soft px-4 py-2.5 md:px-6", className)}>
      <div className="flex min-w-0 items-baseline gap-2.5">
        {crumbs && (
          // On desktop the top bar shows the trail; phones keep it here.
          <nav aria-label={t("topbar.breadcrumb")} className="text-[13px] text-ink-4 shell:hidden">
            {crumbs.map((c, i) => (
              <span key={i}>
                {i > 0 && <span className="mx-1 text-ink-6">/</span>}
                {c.href ? (
                  <Link href={c.href} className="hit-y text-ink-4 hover:text-ink">{c.label}</Link>
                ) : (
                  <span className={cn("text-ink", c.mono && "mono")} aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        {title && <h1 className={cn("m-0 truncate text-[15px] font-semibold", crumbs && "max-shell:sr-only")}>{title}</h1>}
        {meta && <span className="hidden text-[13px] text-ink-4 md:inline">{meta}</span>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function PageBody({ children, className, width = "wide" }: { children: ReactNode; className?: string; width?: "wide" | "narrow" | "full" }) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-5 px-4 pb-10 pt-5 md:px-7 md:pt-6",
        width === "wide" && "max-w-[1480px]",
        width === "narrow" && "max-w-[1180px]",
        width === "full" && "max-w-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
