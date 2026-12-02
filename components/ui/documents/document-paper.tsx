"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { useUiT } from "../i18n";
import { formatAmount } from "../lib/money";
import { formatDecimal } from "../lib/decimal";
import { unitLabel } from "../lib/money";
import { countryName } from "../display";
import paper from "./paper.module.css";

export interface PaperParty {
  name: string;
  lines?: string[];
  country?: string;
}

export interface PaperLine {
  key: string;
  description: string;
  detail?: string;
  hs?: string;
  quantity: string;
  unit: string;
  price: string;
  amount: string;
}

export interface DocumentPaperProps {
  /** "Commercial invoice" (from the pack or template). */
  title: string;
  number: string;
  date: string;
  from: PaperParty;
  to: PaperParty;
  /** Extra header facts (Incoterm, ports, payment terms…). */
  meta?: { label: string; value: ReactNode }[];
  lines: PaperLine[];
  currency: string;
  totals: { label: string; amount: string; strong?: boolean }[];
  notes?: ReactNode;
  /** Template language (documents in the buyer's language): direction and number format follow it. */
  locale?: string;
  /** "Draft" watermark until finalised. */
  draft?: boolean;
  /** Highlight a field (e.g. while reviewing it). */
  highlight?: string;
  className?: string;
}

/**
 * Generated document preview on white paper (always white, both themes): letterhead, parties, facts, line
 * items with HS codes, totals, notes. Scales to its container; print layouts live in the print module.
 */
export function DocumentPaper({ title, number, date, from, to, meta = [], lines, currency, totals, notes, locale, draft, highlight, className }: DocumentPaperProps) {
  const t = useUiT();
  const loc = locale ?? getLocaleContext().formatLocale;
  const hl = (k: string) => highlight === k && "rounded-[2px] bg-[color-mix(in_oklab,var(--color-ai-cyan)_22%,transparent)] outline outline-2 outline-ai-blue/50";
  return (
    <article
      lang={locale}
      className={cn(paper.paper, "relative mx-auto aspect-[1/1.414] w-full max-w-[720px] overflow-hidden rounded-[4px] bg-paper p-[6%] text-(--paper-ink) shadow-lift ring-1 ring-black/5 [font-size:clamp(8px,1.45cqw,12px)]", className)}
      aria-label={`${title} ${number}`}
    >
      {draft && (
        // Drawn as generated content: a faint mark, not text, so contrast checks and copy-paste skip it.
        <span
          aria-hidden="true"
          data-mark={t("paper.draft")}
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10cqw] font-bold uppercase tracking-[0.2em] text-(--paper-watermark) [transform:rotate(-24deg)] after:content-[attr(data-mark)]"
        />
      )}
      <header className="flex items-start justify-between gap-6 border-b border-(--paper-line) pb-[3%]">
        <div>
          <div className="text-[1.9em] font-semibold tracking-[-0.01em]">{title}</div>
          <div className={cn("mono mt-1 text-[1.05em] text-(--paper-ink-3)", hl("number"))}>{number}</div>
        </div>
        <div className="text-end text-[0.95em] leading-[1.5] text-(--paper-ink-3)">
          <div className="text-[1.15em] font-semibold text-(--paper-ink)">{from.name}</div>
          {from.lines?.map((l) => <div key={l}>{l}</div>)}
          {from.country && <div>{countryName(from.country)}</div>}
        </div>
      </header>
      <section className="grid grid-cols-2 gap-[4%] py-[3%] text-[0.95em] leading-[1.5]">
        <div>
          <div className="mb-1 text-[0.8em] font-medium uppercase tracking-[0.08em] text-(--paper-ink-4)">{t("paper.billTo")}</div>
          <div className={cn("text-[1.1em] font-semibold", hl("to"))}>{to.name}</div>
          {to.lines?.map((l) => <div key={l} className="text-(--paper-ink-3)">{l}</div>)}
          {to.country && <div className="text-(--paper-ink-3)">{countryName(to.country)}</div>}
        </div>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-(--paper-ink-4)">{t("paper.date")}</dt>
          <dd className={cn("m-0 text-end tabular-nums", hl("date"))}>{date}</dd>
          {meta.map((m) => (
            <div key={m.label} className="contents">
              <dt className="text-(--paper-ink-4)">{m.label}</dt>
              <dd className={cn("m-0 text-end", hl(m.label))}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <table className="w-full border-collapse text-[0.95em]">
        <thead>
          <tr className="border-y border-(--paper-line) text-[0.8em] uppercase tracking-[0.06em] text-(--paper-ink-4)">
            <th className="py-[1.2%] text-start font-medium">{t("paper.description")}</th>
            <th className="py-[1.2%] text-start font-medium">{t("paper.hs")}</th>
            <th className="py-[1.2%] text-end font-medium">{t("paper.qty")}</th>
            <th className="py-[1.2%] text-end font-medium">{t("paper.price")}</th>
            <th className="py-[1.2%] text-end font-medium">{t("paper.amount", { currency })}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className={cn("border-b border-(--paper-line-soft) align-top", hl(l.key))}>
              <td className="py-[1.2%] pe-2">
                <div className="font-medium">{l.description}</div>
                {l.detail && <div className="text-[0.9em] text-(--paper-ink-4)">{l.detail}</div>}
              </td>
              <td className="mono py-[1.2%] text-[0.92em] text-(--paper-ink-3)">{l.hs}</td>
              <td className="py-[1.2%] text-end tabular-nums">
                {formatDecimal(l.quantity, loc)} {unitLabel(l.unit)}
              </td>
              <td className="py-[1.2%] text-end tabular-nums">{formatAmount(l.price, currency, { locale: loc, digits: Math.max(2, l.price.split(".")[1]?.length ?? 0) })}</td>
              <td className="py-[1.2%] text-end font-medium tabular-nums">{formatAmount(l.amount, currency, { locale: loc })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ms-auto mt-[3%] w-[45%] text-[0.95em]">
        {totals.map((x) => (
          <div key={x.label} className={cn("flex justify-between py-[0.8%]", x.strong && "mt-1 border-t border-(--paper-ink) pt-[1.5%] text-[1.15em] font-semibold")}>
            <span className={x.strong ? "" : "text-(--paper-ink-3)"}>{x.label}</span>
            <span className={cn("tabular-nums", hl(`total:${x.label}`))}>
              {formatAmount(x.amount, currency, { locale: loc })} {x.strong && <span className="text-[0.8em] font-normal text-(--paper-ink-4)">{currency}</span>}
            </span>
          </div>
        ))}
      </div>
      {notes && <footer className="absolute inset-x-[6%] bottom-[5%] border-t border-(--paper-line) pt-[2%] text-[0.85em] leading-[1.5] text-(--paper-ink-4)">{notes}</footer>}
    </article>
  );
}
