"use client";

/** The frame for access screens (sign in, sign up, invitation, reset): brand side + one calm form card. */
import "../shell.css";
import Link from "next/link";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { LogoMark, Wordmark } from "../logo";
import { ShellIcon, type ShellIconName } from "../nav-icons";
import { useT } from "../i18n";

function Pledge({ icon, title, body }: { icon: ShellIconName; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-panel text-ink-3 shadow-raise ring-1 ring-inset ring-line">
        <ShellIcon name={icon} size={15} />
      </span>
      <span>
        <span className="block text-[14px] font-medium text-ink">{title}</span>
        <span className="block text-[13px] leading-[19px] text-ink-3">{body}</span>
      </span>
    </li>
  );
}

export function AuthFrame({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const t = useT("shell");
  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside className="relative hidden w-[44%] max-w-[620px] shrink-0 flex-col justify-between overflow-hidden border-e border-line px-12 py-10 min-[1024px]:flex">
        <Link href="/" aria-label={t("brand.home")} className="flex w-fit items-center gap-2.5">
          <LogoMark id="auth" width={38} height={25} />
          <Wordmark className="text-[20px]" />
        </Link>
        <div className="max-w-[420px]">
          <p className="m-0 text-[28px] font-semibold leading-[34px] tracking-[-0.02em] text-ink">{t("access.aside.title")}</p>
          <p className="m-0 mt-3 text-[15px] leading-[22px] text-ink-3">{t("brand.tagline")}</p>
          <ul className="m-0 mt-8 flex list-none flex-col gap-5 p-0">
            <Pledge icon="approvals" title={t("access.aside.approvalTitle")} body={t("access.aside.approvalBody")} />
            <Pledge icon="globe" title={t("access.aside.globalTitle")} body={t("access.aside.globalBody")} />
            <Pledge icon="activity" title={t("access.aside.historyTitle")} body={t("access.aside.historyBody")} />
          </ul>
        </div>
        <p className="m-0 text-[12px] text-ink-3">{t("access.aside.footer")}</p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col items-center justify-center bg-panel px-4 py-10 sm:px-8">
        <Link href="/" aria-label={t("brand.home")} className="mb-8 flex items-center gap-2 min-[1024px]:hidden">
          <LogoMark id="auth-m" width={34} height={22} />
          <Wordmark className="text-[18px]" />
        </Link>
        <div className={cn("w-full motion-safe:animate-up", wide ? "max-w-[560px]" : "max-w-[420px]")}>{children}</div>
      </main>
    </div>
  );
}

export function AuthHeading({ title, sub, eyebrow }: { title: ReactNode; sub?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className="m-0 mb-2 text-[12px] font-medium uppercase tracking-[0.06em] text-ink-4">{eyebrow}</p>}
      <h1 className="m-0 text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">{title}</h1>
      {sub && <p className="m-0 mt-2 text-[14px] leading-[21px] text-ink-3">{sub}</p>}
    </div>
  );
}

export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-panel border border-line bg-panel p-5 shadow-[0_1px_2px_rgb(24_24_27/0.04),0_8px_24px_-12px_rgb(24_24_27/0.08)] sm:p-6", className)}>{children}</div>;
}

// F0-STANDIN: replace Field / TextInput / SelectInput with the inputs from @/components/ui (F0 ui) once they land.
type FieldProps = { label: string; hint?: ReactNode; error?: string | null; optional?: boolean };

export const TextField = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(function TextField({ label, hint, error, optional, className, id, ...rest }, ref) {
  const t = useT("shell");
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fid} className="flex items-baseline justify-between text-[13px] font-medium text-ink-2">
        {label}
        {optional && <span className="text-[12px] font-normal text-ink-4">{t("common.optional")}</span>}
      </label>
      <input
        ref={ref}
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
        className={cn(
          "h-10 rounded-control border bg-panel px-3 text-[14px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-5 max-md:h-11",
          error ? "border-block focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-block)_16%,transparent)]" : "border-control hover:border-ink-6 focus:border-action focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-action)_14%,transparent)]",
        )}
        {...rest}
      />
      {error ? (
        <p id={`${fid}-err`} className="m-0 text-[12.5px] text-block-ink">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="m-0 text-[12.5px] text-ink-4">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export function SelectField({ label, hint, error, className, id, children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fid} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      <span className="relative">
        <select
          id={fid}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          className={cn("h-10 w-full appearance-none rounded-control border bg-panel pe-9 ps-3 text-[14px] text-ink outline-none focus:border-action max-md:h-11", error ? "border-block" : "border-control hover:border-ink-6")}
          {...rest}
        >
          {children}
        </select>
        <ShellIcon name="chevronDown" size={14} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ink-4" />
      </span>
      {error ? (
        <p id={`${fid}-err`} className="m-0 text-[12.5px] text-block-ink">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="m-0 text-[12.5px] text-ink-4">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const authPrimary =
  "press inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-on-ink hover:bg-navy hover:text-on-ink disabled:opacity-50 max-md:h-12";
export const authSecondary =
  "press inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] border border-control bg-panel px-4 text-[14px] font-medium text-ink-2 hover:bg-subtle hover:text-ink disabled:opacity-50 max-md:h-12";

export function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="my-5 flex items-center gap-3 text-[12px] text-ink-4">
      <span className="h-px flex-1 bg-line" />
      {children}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function Notice({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "block"; children: ReactNode }) {
  const cls = {
    neutral: "bg-subtle text-ink-2 ring-line",
    ok: "bg-ok-tint text-ok-ink ring-ok-line",
    warn: "bg-warn-tint text-warn-ink ring-warn-line",
    block: "bg-block-tint text-block-ink ring-block-line",
  }[tone];
  return (
    <div role={tone === "block" ? "alert" : "status"} className={cn("mb-4 rounded-card px-3.5 py-2.5 text-[13px] leading-[19px] ring-1 ring-inset", cls)}>
      {children}
    </div>
  );
}

export function emailValid(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}
