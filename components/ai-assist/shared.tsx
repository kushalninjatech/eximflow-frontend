"use client";

/** Small building blocks the AI assist screens share (voice notes, regulatory watch, external systems, AI settings). */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { isApiError, isConflictError } from "@/lib/api/core/errors";
import { Button, ButtonLink, Dialog, Skeleton } from "@/components/ui";
import { IconRefresh } from "@/components/ui/icons";
import { AiMark } from "@/components/ai";

/** Read and write one search param without a navigation entry per keystroke (drawers, tabs, filters). */
export function useParam(name: string): [string | null, (value: string | null, opts?: { push?: boolean }) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const value = params.get(name);
  const set = useCallback(
    (next: string | null, opts: { push?: boolean } = {}) => {
      const p = new URLSearchParams(window.location.search);
      if (next === null || next === "") p.delete(name);
      else p.set(name, next);
      const qs = p.toString();
      const url = `${pathname}${qs ? `?${qs}` : ""}`;
      if (opts.push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [name, pathname, router],
  );
  return [value, set];
}

/** Set several search params at once (one navigation). */
export function useSetParams(): (patch: Record<string, string | null>, opts?: { push?: boolean }) => void {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (patch, opts = {}) => {
      const p = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") p.delete(k);
        else p.set(k, v);
      }
      const qs = p.toString();
      const url = `${pathname}${qs ? `?${qs}` : ""}`;
      if (opts.push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [pathname, router],
  );
}

/** A titled section on a settings-style page. */
export function Section({ title, description, actions, children, className, id }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id ? `${id}-title` : undefined} className={cn("rounded-panel border border-hairline bg-panel shadow-raise", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="m-0 text-[14.5px] font-semibold text-ink">
            {title}
          </h2>
          {description && <p className="m-0 mt-0.5 max-w-[640px] text-[13px] leading-5 text-ink-4">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** The manual twin when an AI feature is off: what happens without AI, and where to switch it on. */
export function AiOffPanel({ title, body, action, settings = true, className }: { title: string; body: ReactNode; action?: ReactNode; settings?: boolean; className?: string }) {
  const t = useT("purser");
  return (
    <div role="status" className={cn("flex flex-col items-center gap-3 rounded-panel border border-dashed border-line px-6 py-12 text-center", className)}>
      <span className="flex size-11 items-center justify-center rounded-[12px] border border-line bg-subtle opacity-70 grayscale">
        <AiMark size={18} />
      </span>
      <div>
        <p className="m-0 text-[15px] font-semibold text-ink">{title}</p>
        <div className="m-0 mx-auto mt-1 max-w-[460px] text-[13.5px] leading-[21px] text-ink-3">{body}</div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {action}
        {settings && (
          <ButtonLink href="/settings/ai" variant="secondary" size="sm">
            {t("common.aiSettings")}
          </ButtonLink>
        )}
      </div>
    </div>
  );
}

/** Someone else changed the record (412): reload and look again. */
export function StaleDialog({ open, onClose, onReload, noun }: { open: boolean; onClose: () => void; onReload: () => void; noun: string }) {
  const t = useT("purser");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={t("common.staleTitle")}
      description={t("common.staleBody", { noun })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button
            variant="primary"
            icon={<IconRefresh size={14} />}
            onClick={() => {
              onReload();
              onClose();
            }}
          >
            {t("common.reload")}
          </Button>
        </>
      }
    />
  );
}

/** 412 → the stale dialog; anything else → an inline message. */
export function isStale(err: unknown): boolean {
  return isConflictError(err) || isApiError(err, "precondition_failed");
}

/** A server refusal with a stable code (409 `already_decided`, 400 `option_unknown`…). */
export function codeOf(err: unknown): string | undefined {
  return isApiError(err) ? err.code : undefined;
}

/** A small figure with its label (summary strips). */
export function Figure({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "neutral" | "warn" | "block" | "ok" }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[12px] text-ink-4">{label}</span>
      <span className={cn("text-[20px] font-semibold leading-7 tracking-[-0.015em] tabular-nums", tone === "warn" ? "text-warn-ink" : tone === "block" ? "text-block-ink" : tone === "ok" ? "text-ok-ink" : "text-ink")}>{value}</span>
      {hint && <span className="truncate text-[12px] text-ink-4">{hint}</span>}
    </div>
  );
}

/** Card-list skeleton (rows of cards on every width). */
export function CardsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-card border border-line-soft px-4 py-4">
          <Skeleton className="size-9" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-6 w-20 max-md:hidden" />
        </div>
      ))}
    </div>
  );
}

/** Key → value rows inside a drawer section. */
export function Facts({ items, className }: { items: { label: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("m-0 grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[13px]", className)}>
      {items.map((it, i) => (
        <div key={i} className="contents">
          <dt className="text-ink-4">{it.label}</dt>
          <dd className="m-0 min-w-0 text-ink">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A drawer section with a small heading. */
export function DrawerSection({ title, children, aside, className }: { title: ReactNode; children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-line-soft px-5 py-5 last:border-b-0", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="m-0 text-[12.5px] font-semibold text-ink-3">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * A horizontal rail for tabs or filter chips that don't fit on a phone: it scrolls inside itself, keeps the
 * selected item in view (deep links like ?tab=activity) and fades the edge that has more to scroll to.
 */
export function ScrollRail({ active, className, children }: { active?: string | null; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setEdges((e) => {
      const next = { start: left > 2, end: max - left > 2 };
      return e.start === next.start && e.end === next.end ? e : next;
    });
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]');
    if (on && el.scrollWidth > el.clientWidth) {
      const box = el.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      if (r.right > box.right - 24 || r.left < box.left + 24) el.scrollLeft += r.left - box.left - (box.width - r.width) / 2;
    }
    measure();
  }, [active, measure]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  const fade = edges.start && edges.end ? "rail-fade-both" : edges.end ? "rail-fade-end" : edges.start ? "rail-fade-start" : "";
  return (
    <div ref={ref} onScroll={measure} data-fade={fade || undefined} className={cn("no-scrollbar overflow-x-auto", className)} style={fade ? { maskImage: FADES[fade], WebkitMaskImage: FADES[fade] } : undefined}>
      {children}
    </div>
  );
}

const FADES = {
  "rail-fade-end": "linear-gradient(to right, black calc(100% - 32px), transparent)",
  "rail-fade-start": "linear-gradient(to left, black calc(100% - 32px), transparent)",
  "rail-fade-both": "linear-gradient(to right, transparent, black 32px, black calc(100% - 32px), transparent)",
} as const;
