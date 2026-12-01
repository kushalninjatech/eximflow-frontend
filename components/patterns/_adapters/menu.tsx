"use client";

/**
 * Menus and popovers for the patterns, on F0 ui's radix-based DropdownMenu and its popover styling. The call sites
 * keep a render-prop trigger and a `close()` for children, so patterns code doesn't depend on radix directly.
 */
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Popover as RP } from "radix-ui";
import { cn } from "@/lib/cn";
import { DropdownMenu, IconCheck, type MenuEntry } from "@/components/ui";
import { surface } from "@/components/ui/styles";
import m from "@/components/ui/motion.module.css";

type Align = "start" | "end";

/** Props the trigger may spread. Radix merges its own (ref, handlers, aria-expanded) through `asChild`. */
export interface TriggerProps {
  ref?: (el: HTMLElement | null) => void;
  onClick?: () => void;
  "aria-expanded"?: boolean;
  "aria-haspopup"?: "dialog" | "menu";
  "aria-controls"?: string;
}

const NO_PROPS: TriggerProps = {};

export interface PopoverProps {
  trigger: (props: TriggerProps) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: Align;
  side?: "bottom" | "top";
  label: string;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  role?: "dialog" | "menu";
}

/** Anchored panel (filter builder, column picker, revisions). Esc and outside clicks close; focus returns. */
export function Popover({ trigger, children, align = "start", side = "bottom", label, className, open: controlled, onOpenChange }: PopoverProps) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const set = (v: boolean) => {
    setInner(v);
    onOpenChange?.(v);
  };
  return (
    <RP.Root open={open} onOpenChange={set}>
      <RP.Trigger asChild>{trigger(NO_PROPS)}</RP.Trigger>
      <RP.Portal>
        <RP.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          aria-label={label}
          className={cn(m.pop, surface, "z-[120] max-h-[var(--radix-popover-content-available-height)] min-w-[200px] max-w-[calc(100vw-16px)] overflow-auto outline-none", className)}
        >
          {typeof children === "function" ? children(() => set(false)) : children}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  );
}

export interface MenuItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Keyboard hint on the right. */
  hint?: ReactNode;
  onSelect?: () => void;
  href?: string;
  disabled?: boolean;
  /** Why it is disabled (shown beside the item). */
  disabledReason?: string;
  tone?: "danger";
  /** Shows a check mark when true (a choice among options). */
  checked?: boolean;
  /** Section break before this item. */
  separator?: boolean;
  /** Small heading before this item. */
  section?: string;
}

/** Actions menu with arrow keys and type-ahead (radix), from the patterns' item list. */
export function Menu({ trigger, items, label, align = "end", className }: { trigger: (props: TriggerProps) => ReactNode; items: (MenuItem | false | null | undefined)[]; label: string; align?: Align; className?: string }) {
  const router = useRouter();
  const shown = items.filter(Boolean) as MenuItem[];
  const hasChecks = shown.some((i) => i.checked !== undefined);
  const entries: MenuEntry[] = [];
  shown.forEach((it, i) => {
    if (it.separator && i > 0) entries.push({ kind: "separator", key: `sep-${it.id}` });
    if (it.section) entries.push({ kind: "label", key: `lbl-${it.id}`, label: it.section });
    entries.push({
      key: it.id,
      label: it.label,
      icon: it.checked !== undefined ? <span className="text-action">{it.checked ? <IconCheck size={14} /> : null}</span> : hasChecks ? <span /> : it.icon,
      hint: it.disabled && it.disabledReason ? it.disabledReason : it.hint,
      tone: it.tone,
      disabled: it.disabled,
      onSelect: it.href ? () => router.push(it.href!) : it.onSelect,
    });
  });
  return <DropdownMenu trigger={trigger(NO_PROPS)} items={entries} align={align} label={label} className={className} />;
}
