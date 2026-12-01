import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "action" | "dashed" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-navy font-medium",
  secondary: "border border-control bg-white text-ink-2 hover:bg-subtle",
  ghost: "text-ink-3 hover:bg-canvas hover:text-ink",
  action: "bg-gradient-to-r from-action to-ai-blue text-white font-medium hover:from-action-hover",
  dashed: "border border-dashed border-ink-6 bg-white text-ink-3 hover:bg-subtle",
  danger: "border border-block-line bg-white text-block-ink hover:bg-block-tint",
};

const sizes: Record<Size, string> = {
  sm: "h-7 px-2.5 text-[12.5px] rounded-[7px]",
  md: "h-8 px-3 text-[13px] rounded-control",
  lg: "h-9 px-3.5 text-[13.5px] rounded-[9px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string) {
  return cn(
    "press inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 hover:no-underline",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({ variant, size, className, type = "button", ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={cn(buttonClass(variant, size, className), variant === "primary" || variant === "action" ? "text-white hover:text-white" : "hover:text-ink")} {...rest} />;
}
