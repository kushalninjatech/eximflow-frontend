"use client";

// F0-STANDIN: replace with Drawer / Sheet from @/components/ui (F0 ui) once it lands; same props.
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { ShellIcon } from "./nav-icons";
import { useT } from "./i18n";

/**
 * A modal side drawer (desktop) that becomes a full-screen sheet on phones, or a bottom sheet (`side="bottom"`).
 * Focus moves in on open, Tab stays inside, Esc and the scrim close it, focus returns to where it was.
 */
export function Drawer({
  open,
  onClose,
  title,
  headerExtra,
  children,
  footer,
  width = 420,
  side = "end",
  labelledBy,
  label,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  headerExtra?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  side?: "end" | "bottom";
  labelledBy?: string;
  /** Accessible name when the title isn't plain text. */
  label?: string;
}) {
  const t = useT("shell");
  const panel = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restore.current = document.activeElement as HTMLElement | null;
    const p = panel.current;
    const first = p?.querySelector<HTMLElement>("[data-autofocus]") ?? p?.querySelector<HTMLElement>("button, a[href], input, [tabindex]:not([tabindex='-1'])");
    first?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && p) {
        const items = [...p.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      restore.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  const bottom = side === "bottom";
  return createPortal(
    <div className="fixed inset-0 z-[90]">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-scrim motion-safe:animate-[fade-in_180ms_ease-out]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? (typeof title === "string" && !labelledBy ? title : undefined)}
        aria-labelledby={labelledBy}
        style={bottom ? undefined : { maxWidth: width }}
        className={cn(
          "absolute flex flex-col bg-panel text-ink shadow-[0_24px_64px_-16px_rgb(15_21_32/0.4)]",
          bottom
            ? "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[18px] pb-[env(safe-area-inset-bottom)] motion-safe:animate-[sheet-in-up_260ms_var(--ease-out-expo)] md:bottom-auto md:top-[12vh] md:mx-auto md:max-h-[76vh] md:w-[440px] md:rounded-panel md:border md:border-line md:pb-0"
            : "inset-y-0 end-0 w-full motion-safe:animate-[sheet-in-right_240ms_var(--ease-out-expo)] md:inset-y-2 md:end-2 md:rounded-panel md:border md:border-line",
        )}
      >
        {bottom && <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-ink-6 md:hidden" />}
        <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line px-4 max-md:pt-[env(safe-area-inset-top)] md:px-5">
          <div className="min-w-0 flex-1 text-[15px] font-semibold">{title}</div>
          {headerExtra}
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="-me-1.5 flex size-9 shrink-0 items-center justify-center rounded-control text-ink-4 hover:bg-hover hover:text-ink max-md:size-11">
            <ShellIcon name="close" size={16} />
          </button>
        </div>
        <div className="shell-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 border-t border-line px-4 py-3 md:px-5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
