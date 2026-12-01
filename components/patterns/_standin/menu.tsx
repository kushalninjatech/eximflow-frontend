"use client";

/**
 * F0-STANDIN: replace with DropdownMenu / Popover from components/ui once F0 ui lands them.
 * Small, accessible versions: positioned (fixed) under their trigger so table overflow never clips them,
 * arrow keys move through items, Esc and outside clicks close, focus returns to the trigger.
 */
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { IconCheck } from "@/components/ui/icons";

type Align = "start" | "end";

function usePosition(open: boolean, trigger: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, align: Align, side: "bottom" | "top" = "bottom") {
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const place = useCallback(() => {
    const t = trigger.current;
    const p = panel.current;
    if (!t || !p) return;
    const r = t.getBoundingClientRect();
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = align === "end" ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, vw - w - 8));
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    const up = side === "top" ? above > 160 || above > below : h > below && above > below;
    const maxHeight = Math.max(160, (up ? above : below) - 4);
    const top = up ? Math.max(8, r.top - Math.min(h, maxHeight) - 4) : r.bottom + 4;
    setPos({ top, left, maxHeight });
  }, [trigger, panel, align, side]);
  useLayoutEffect(() => {
    if (!open) return;
    place();
    const ro = new ResizeObserver(place);
    if (panel.current) ro.observe(panel.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place, panel]);
  return pos;
}

function useDismiss(open: boolean, close: () => void, refs: RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (refs.some((r) => r.current?.contains(t))) return;
      close();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, close, refs]);
}

// ---------- Popover ----------

export interface PopoverProps {
  /** Render the trigger; spread `props` on a <button>. */
  trigger: (props: { ref: (el: HTMLElement | null) => void; onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "dialog" | "menu"; "aria-controls": string }) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: Align;
  side?: "bottom" | "top";
  label: string;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  role?: "dialog" | "menu";
}

export function Popover({ trigger, children, align = "start", side, label, className, open: controlled, onOpenChange, role = "dialog" }: PopoverProps) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = useCallback(
    (v: boolean) => {
      setInner(v);
      onOpenChange?.(v);
    },
    [onOpenChange],
  );
  const triggerRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const id = useId();
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, [setOpen]);
  useDismiss(open, close, [triggerRef, panelRef]);
  const pos = usePosition(open, triggerRef, panelRef, align, side);

  useEffect(() => {
    if (!open || role !== "dialog") return;
    const el = panelRef.current?.querySelector<HTMLElement>("[data-autofocus], input, select, textarea, button");
    requestAnimationFrame(() => el?.focus());
  }, [open, role]);

  return (
    <>
      {trigger({
        ref: (el) => {
          triggerRef.current = el;
        },
        onClick: () => setOpen(!open),
        "aria-expanded": open,
        "aria-haspopup": role,
        "aria-controls": id,
      })}
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={id}
            role={role}
            aria-label={label}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxHeight }}
            className={cn(
              "fixed z-[110] min-w-[200px] overflow-auto rounded-card border border-line bg-panel text-ink shadow-lift outline-none motion-safe:animate-up",
              className,
            )}
          >
            {typeof children === "function" ? children(close) : children}
          </div>,
          document.body,
        )}
    </>
  );
}

// ---------- Menu ----------

export interface MenuItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Keyboard hint on the right. */
  hint?: ReactNode;
  onSelect?: () => void;
  href?: string;
  disabled?: boolean;
  /** Why it is disabled, said in the tooltip and to screen readers. */
  disabledReason?: string;
  tone?: "danger";
  checked?: boolean;
  /** Section break before this item. */
  separator?: boolean;
  /** Small heading before this item. */
  section?: string;
}

const MenuClose = createContext<() => void>(() => {});

export function Menu({
  trigger,
  items,
  label,
  align = "end",
  className,
}: {
  trigger: PopoverProps["trigger"];
  items: (MenuItem | false | null | undefined)[];
  label: string;
  align?: Align;
  className?: string;
}) {
  const shown = items.filter(Boolean) as MenuItem[];
  return (
    <Popover trigger={trigger} label={label} align={align} role="menu" className={cn("p-1", className)}>
      {(close) => (
        <MenuClose.Provider value={close}>
          <MenuList items={shown} />
        </MenuClose.Provider>
      )}
    </Popover>
  );
}

function MenuList({ items }: { items: MenuItem[] }) {
  const close = useContext(MenuClose);
  const refs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const first = refs.current.findIndex((el, i) => el && !items[i]?.disabled);
    requestAnimationFrame(() => refs.current[first]?.focus());
  }, [items]);
  const move = (from: number, d: number) => {
    const n = items.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + d * k + n) % n;
      if (!items[i].disabled) return refs.current[i]?.focus();
    }
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(i, 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(i, -1);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(-1, 1);
    } else if (e.key === "End") {
      e.preventDefault();
      move(items.length, -1);
    } else if (e.key === "Tab") {
      close();
    }
  };
  return (
    <>
      {items.map((it, i) => {
        const cls = cn(
          "flex min-h-8 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] outline-none max-md:min-h-11",
          it.disabled ? "cursor-not-allowed text-ink-5" : it.tone === "danger" ? "text-block-ink hover:bg-block-tint focus:bg-block-tint" : "text-ink-2 hover:bg-hover focus:bg-hover hover:text-ink",
        );
        const body = (
          <>
            {it.checked !== undefined && <span className="flex w-4 justify-center text-action">{it.checked && <IconCheck size={14} />}</span>}
            {it.icon && <span className="flex w-4 justify-center text-ink-4" aria-hidden="true">{it.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            {it.hint && <span className="text-[11.5px] text-ink-5">{it.hint}</span>}
          </>
        );
        const common = {
          ref: (el: HTMLElement | null) => {
            refs.current[i] = el;
          },
          role: it.checked !== undefined ? "menuitemcheckbox" : "menuitem",
          "aria-checked": it.checked,
          "aria-disabled": it.disabled || undefined,
          title: it.disabled ? it.disabledReason : undefined,
          tabIndex: -1,
          onKeyDown: (e: KeyboardEvent) => onKey(e, i),
          className: cls,
        };
        return (
          <div key={it.id}>
            {it.separator && i > 0 && <div role="separator" className="my-1 h-px bg-line-soft" />}
            {it.section && <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-5">{it.section}</div>}
            {it.href && !it.disabled ? (
              <Link href={it.href} {...common} ref={common.ref as (el: HTMLAnchorElement | null) => void} onClick={close}>
                {body}
              </Link>
            ) : (
              <button
                type="button"
                {...common}
                ref={common.ref as (el: HTMLButtonElement | null) => void}
                onClick={() => {
                  if (it.disabled) return;
                  close();
                  it.onSelect?.();
                }}
              >
                {body}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
