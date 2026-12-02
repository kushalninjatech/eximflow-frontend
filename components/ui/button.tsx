"use client";

import Link from "next/link";
import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { DropdownMenu as DM } from "radix-ui";
import { cn } from "@/lib/cn";
import { AiMark } from "@/components/ai/mark";
import { useUiT } from "./i18n";
import { IconChevronDown } from "./icons";
import { Tooltip, type MenuEntry } from "./overlay";
import { menuItem, surface } from "./styles";
import m from "./motion.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "action" | "dashed" | "danger" | "dangerSolid" | "ai" | "link";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink text-on-ink font-medium hover:bg-ink-2 shadow-raise",
  secondary: "border border-control bg-panel text-ink-2 hover:bg-subtle hover:border-ink-6 shadow-raise",
  ghost: "text-ink-3 hover:bg-subtle hover:text-ink",
  action: "bg-action text-on-action font-medium hover:bg-action-hover shadow-raise",
  dashed: "border border-dashed border-ink-6 bg-panel text-ink-3 hover:bg-subtle hover:text-ink",
  danger: "border border-block-line bg-panel text-block-ink hover:bg-block-tint",
  dangerSolid: "bg-block text-on-status font-medium hover:bg-block-ink shadow-raise",
  // AI twin actions only ("Draft with AI"): the gradient ring marks AI work.
  ai: "border border-transparent text-ink font-medium shadow-raise [background:linear-gradient(var(--color-panel),var(--color-panel))_padding-box,linear-gradient(100deg,var(--color-ai-cyan),var(--color-ai-blue)_55%,var(--color-ai-coral))_border-box] hover:[background:linear-gradient(var(--color-subtle),var(--color-subtle))_padding-box,linear-gradient(100deg,var(--color-ai-cyan),var(--color-ai-blue)_55%,var(--color-ai-coral))_border-box]",
  link: "text-action hover:text-action-hover hover:underline underline-offset-2 !h-auto !px-0",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-[12.5px] rounded-[7px] gap-1.5",
  md: "h-8 px-3 text-[13px] rounded-control gap-2",
  lg: "h-10 px-4 text-[14px] rounded-[9px] gap-2",
};

/** 44 px hit area on phones and touch screens (tablets) without changing the visual size. */
export const touchTarget =
  "relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-1/2 max-md:after:h-11 max-md:after:-translate-y-1/2 max-md:after:content-[''] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']";
const touch = touchTarget;

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", className?: string) {
  return cn(
    "press inline-flex select-none items-center justify-center whitespace-nowrap hover:no-underline disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    touch,
    variants[variant],
    sizes[size],
    className,
  );
}

export function Spinner({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn("animate-spin", className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: ReactNode;
  /** Icon after the label (chevrons). */
  iconEnd?: ReactNode;
  /** Shows a spinner, keeps the width and blocks clicks. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant, size, className, type = "button", icon, iconEnd, loading, disabled, children, ...rest }, ref) {
  const ai = variant === "ai";
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size={size === "sm" ? 12 : 14} /> : ai && !icon ? <AiMark size={size === "sm" ? 12 : 14} /> : icon}
      {children}
      {iconEnd}
    </button>
  );
});

type LinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode; iconEnd?: ReactNode };

/** A link styled as a button (navigation, not an action). */
export function ButtonLink({ variant, size, className, icon, iconEnd, children, ...rest }: LinkProps) {
  const solid = variant === "primary" || variant === "action" || variant === "dangerSolid";
  return (
    <Link className={cn(buttonClass(variant, size, className), solid ? (variant === "primary" ? "text-on-ink hover:text-on-ink" : variant === "action" ? "text-on-action hover:text-on-action" : "text-on-status hover:text-on-status") : variant === "link" ? "" : "hover:text-ink")} {...rest}>
      {variant === "ai" && !icon ? <AiMark size={14} /> : icon}
      {children}
      {iconEnd}
    </Link>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** Accessible name; also shown as the tooltip. */
  label: string;
  icon: ReactNode;
  variant?: "ghost" | "secondary" | "primary" | "danger";
  size?: ButtonSize;
  shortcut?: string;
  /** Hide the tooltip (e.g. inside a menu trigger that has its own label). */
  noTooltip?: boolean;
  loading?: boolean;
}

const iconSizes: Record<ButtonSize, string> = { sm: "size-7 rounded-[7px]", md: "size-8 rounded-control", lg: "size-10 rounded-[9px]" };

/** Square icon-only button with a label for screen readers and a tooltip. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, icon, variant = "ghost", size = "md", shortcut, noTooltip, loading, className, type = "button", disabled, ...rest }, ref) {
  const btn = (
    <button ref={ref} type={type} aria-label={label} disabled={disabled || loading} className={cn(buttonClass(variant, size), "!px-0", iconSizes[size], className)} {...rest}>
      {loading ? <Spinner /> : icon}
    </button>
  );
  return noTooltip ? btn : (
    <Tooltip content={label} shortcut={shortcut}>
      {btn}
    </Tooltip>
  );
});

/** Main action plus a menu of alternatives ("Save" | "Save and new", "Save as draft"). */
export function SplitButton({ variant = "primary", size = "md", items, menuLabel, className, ...main }: ButtonProps & { items: Exclude<MenuEntry, { kind: "check" }>[]; menuLabel?: string }) {
  const t = useUiT();
  const divider = variant === "primary" || variant === "action" ? "border-s border-on-ink/20" : "border-s border-control";
  return (
    <span className={cn("inline-flex items-stretch", className)}>
      <Button variant={variant} size={size} {...main} className="rounded-e-none" />
      <DM.Root modal={false}>
        <DM.Trigger asChild>
          <button type="button" aria-label={menuLabel ?? t("button.moreOptions")} disabled={main.disabled} className={cn(buttonClass(variant, size), "!px-2 rounded-s-none border-s-0", divider)}>
            <IconChevronDown size={13} />
          </button>
        </DM.Trigger>
        <DM.Portal>
          <DM.Content align="end" sideOffset={6} collisionPadding={8} className={cn(m.pop, surface, "z-[130] min-w-48 p-1")}>
            {items.map((it) =>
              it.kind === "separator" ? (
                <DM.Separator key={it.key} className="-mx-1 my-1 h-px bg-hairline" />
              ) : it.kind === "label" ? (
                <DM.Label key={it.key} className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4">
                  {it.label}
                </DM.Label>
              ) : (
                <DM.Item key={it.key} disabled={it.disabled} onSelect={it.onSelect} className={cn(menuItem, it.tone === "danger" && "text-block-ink")}>
                  {it.icon && <span className="flex w-4 justify-center text-ink-4">{it.icon}</span>}
                  {it.label}
                </DM.Item>
              ),
            )}
          </DM.Content>
        </DM.Portal>
      </DM.Root>
    </span>
  );
}
