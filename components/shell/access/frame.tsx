"use client";

/** The frame for access screens (sign in, sign up, invitation, reset): brand side + one calm form card. */
import "../shell.css";
import Link from "next/link";
import type { ReactNode } from "react";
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
        <Link href="/" aria-label={t("brand.home")} className="hit flex w-fit items-center gap-2.5">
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
        <Link href="/" aria-label={t("brand.home")} className="hit mb-8 flex w-fit items-center gap-2 min-[1024px]:hidden">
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

export const authPrimary =
  "press inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-on-ink hover:bg-navy hover:text-on-ink disabled:opacity-50 max-md:h-12 pointer-coarse:h-11";
export const authSecondary =
  "press inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] border border-control bg-panel px-4 text-[14px] font-medium text-ink-2 hover:bg-subtle hover:text-ink disabled:opacity-50 max-md:h-12 pointer-coarse:h-11";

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
