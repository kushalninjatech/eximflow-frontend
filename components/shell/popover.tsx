"use client";

// F0-STANDIN: replace with Popover from @/components/ui (F0 ui) once it lands; keep the anchor/placement props.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export type Placement = "bottom-end" | "bottom-start" | "right-start" | "right-end" | "top-start";

/**
 * A panel anchored to a button, rendered in a portal with fixed positioning (never clipped by scrolling
 * sidebars). Closes on outside press and Esc, returns focus to the anchor, keeps inside the viewport.
 */
export function Popover({
  open,
  onClose,
  anchor,
  placement = "bottom-end",
  label,
  children,
  className,
  role = "dialog",
}: {
  open: boolean;
  onClose: () => void;
  anchor: RefObject<HTMLElement | null>;
  placement?: Placement;
  label: string;
  children: ReactNode;
  className?: string;
  role?: "dialog" | "menu";
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const place = useCallback(() => {
    const a = anchor.current?.getBoundingClientRect();
    const p = panel.current;
    if (!a || !p) return;
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    let top = 0;
    let left = 0;
    if (placement.startsWith("bottom")) {
      top = a.bottom + gap;
      left = placement === "bottom-end" ? a.right - w : a.left;
      if (top + h > vh - 8) top = Math.max(8, a.top - gap - h);
    } else if (placement.startsWith("right")) {
      left = a.right + gap;
      top = placement === "right-end" ? a.bottom - h : a.top;
    } else {
      top = a.top - gap - h;
      left = a.left;
    }
    left = Math.min(Math.max(8, left), vw - w - 8);
    top = Math.min(Math.max(8, top), vh - h - 8);
    setPos({ top, left });
  }, [anchor, placement]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        anchor.current?.focus();
      }
    };
    const onResize = () => place();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    // Move focus into the panel for keyboard users.
    const first = panel.current?.querySelector<HTMLElement>("[data-autofocus], button:not([disabled]), a[href], input, select, [tabindex]:not([tabindex='-1'])");
    first?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, onClose, anchor, place]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={panel}
      role={role}
      aria-label={label}
      style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
      className={cn(
        "fixed z-[110] min-w-[220px] origin-top rounded-card border border-line bg-panel text-ink shadow-[0_16px_40px_-12px_rgb(15_21_32/0.28),0_0_0_1px_rgb(15_21_32/0.02)] motion-safe:animate-[pop_160ms_var(--ease-out-expo)]",
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Roving arrow-key focus across [role=menuitem] / [data-menu-item] children. */
export function menuKeyDown(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemradio], [data-menu-item]")].filter((el) => !el.hasAttribute("disabled"));
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
  items[next].focus();
}
