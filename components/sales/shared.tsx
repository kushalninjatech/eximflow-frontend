"use client";

/**
 * Pieces every sales screen shares: the namespace translator, status text, buyer chip, amounts, the
 * validity and margin indicators, the chain strip (enquiry → quotation → order → PI → POs/shipments),
 * section cards and the permission/AI context. Screens import from here, never from each other.
 */
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { formatMoneyCompact } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { dayKey } from "@/lib/dates";
import { canSeeCosts, usePermission, usePermissions } from "@/lib/permissions";
import { useAiFeature } from "@/lib/api/me";
import type { Tone } from "@/lib/api/core/types";
import { MoneyText as UiMoneyText, PartyChip, Tooltip, countryName } from "@/components/ui";
import { usePort } from "@/lib/api/reference";
import { NotStated, StatusText, formatDecimal } from "@/components/patterns";
import { getLocaleContext } from "@/lib/locale-context";
import { statusTone, type ChainLink } from "@/lib/api/sales";
import { directoryCountry } from "@/lib/api/sales/directory";
import { daysBetween } from "@/lib/api/quotations/logic";
import type { Quotation } from "@/lib/api/sales/types";

/** Sales translator with typed keys. */
export function useSalesT() {
  return useT("sales");
}

export type SalesT = ReturnType<typeof useSalesT>;

/** For keys built at runtime (`status.${s}`): same catalogue, untyped key. */
export function useSalesTx(): (key: string, values?: Record<string, string | number>) => string {
  const t = useT("sales");
  return t as unknown as (key: string, values?: Record<string, string | number>) => string;
}

/** Today in the workspace's zone (YYYY-MM-DD), refreshed every minute. */
export function useToday(): string {
  const now = useNow(60_000);
  return dayKey(now);
}

/** Who may do what in sales (backend permissions.py; hiding is courtesy, the server enforces). */
export function useSalesAccess() {
  const { permissions, ready } = usePermissions();
  const canWrite = usePermission("trade:write");
  const canDecide = usePermission("approvals:decide");
  const canRestore = usePermission("records:archived");
  const costs = canSeeCosts(permissions);
  const analysis = useAiFeature("smart_inbox");
  const drafting = useAiFeature("document_drafting");
  return { ready, canWrite, canDecide, canRestore, canSeeCosts: costs, aiAnalysis: analysis, aiDrafting: drafting };
}

export function SalesStatus({ status, className }: { status: string; className?: string }) {
  const tx = useSalesTx();
  return (
    <StatusText tone={statusTone(status)} className={className}>
      {tx(`status.${status}`)}
    </StatusText>
  );
}

/** Buyer chip with the flag when the country is known. */
export function BuyerChip({ id, name, size = "md", href, className }: { id: string | null | undefined; name: string | null | undefined; size?: "sm" | "md"; href?: string; className?: string }) {
  const t = useSalesT();
  if (!name) return <span className={cn("text-[13px] text-ink-4", className)}>{t("common.prospect")}</span>;
  return <PartyChip name={name} country={directoryCountry(id) ?? undefined} size={size} href={href} className={className} />;
}

/** Exact amount with the ISO code muted after; "Not stated" when missing, "Hidden for your role" when withheld. */
export function Amount({ amount, currency, hidden, className, size }: { amount: string | null | undefined; currency: string | null | undefined; hidden?: boolean; className?: string; size?: "sm" | "md" | "lg" | "xl" }) {
  if (!hidden && (amount === null || amount === undefined || !currency)) return <NotStated />;
  return <UiMoneyText amount={amount ?? "0"} currency={currency ?? "USD"} hidden={hidden} className={className} size={size} />;
}

/** "Valid 2 more days" / "Expired 3 days ago", toned by urgency (QUO-01, QUO-02). */
export function ValidityText({ q, className }: { q: Pick<Quotation, "status" | "valid_until">; className?: string }) {
  const t = useSalesT();
  const today = useToday();
  if (!q.valid_until) return <span className={cn("text-[12.5px] text-ink-4", className)}>{t("validity.none")}</span>;
  const days = daysBetween(today, q.valid_until);
  const live = q.status === "sent" || q.status === "draft";
  const tone: Tone = days < 0 && live ? "block" : live && days <= 3 ? "warn" : "neutral";
  const label = days < 0 ? t("validity.expired", { count: -days }) : days === 0 ? t("validity.today") : t("validity.days", { count: days });
  return (
    <span className={cn("whitespace-nowrap text-[12.5px]", tone === "block" ? "text-block-ink" : tone === "warn" ? "text-warn-ink" : "text-ink-3", className)} title={q.valid_until}>
      {label}
    </span>
  );
}

/** Margin % with its floor state (QUO-01, QUO-02). Withheld roles see "Hidden for your role". */
export function MarginText({ q, className }: { q: Pick<Quotation, "margin_pct" | "costs_visible" | "margin_approval">; className?: string }) {
  const t = useSalesT();
  if (q.costs_visible === false) return <span className={cn("text-[12.5px] text-ink-4", className)}>{t("common.hiddenForRole")}</span>;
  if (q.margin_pct === null || q.margin_pct === undefined) return <NotStated />;
  const a = q.margin_approval;
  const tone = a?.required ? "text-block-ink" : a?.below_floor ? "text-warn-ink" : "text-ok-ink";
  const note = a?.required ? (a.status === "requested" ? t("margin.belowFloorRequested") : t("margin.belowFloor")) : a?.below_floor ? t("margin.belowFloorApproved") : null;
  const text = <span className={cn("mono tabular-nums text-[12.5px] font-medium", tone, className)}>{`${q.margin_pct}%`}</span>;
  return note ? <Tooltip content={note}>{text}</Tooltip> : text;
}

/** The chain strip under a record header: where this record came from and where it went. */
export function ChainStrip({ links, className }: { links: ChainLink[]; className?: string }) {
  const tx = useSalesTx();
  const t = useSalesT();
  if (links.length < 2) return null;
  return (
    <nav aria-label={t("chain.label")} className={cn("no-scrollbar relative flex min-w-0 items-center gap-x-1.5 gap-y-1 text-[12.5px] max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 md:flex-wrap", className)}>
      {links.map((l, i) => (
        <span key={`${l.kind}-${l.id}-${i}`} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          {i > 0 && (
            <span aria-hidden="true" className="text-ink-5 rtl:-scale-x-100">
              →
            </span>
          )}
          {l.current || !l.href ? (
            <span className={cn("inline-flex items-center gap-1 rounded-chip px-1.5 py-0.5", l.current ? "bg-subtle font-medium text-ink" : "text-ink-3")} aria-current={l.current ? "page" : undefined}>
              <span className="text-ink-4">{tx(`chain.${l.kind}`)}</span>
              <span className="mono">{l.ref}</span>
            </span>
          ) : (
            <Link href={l.href} className="inline-flex items-center gap-1 rounded-chip px-1.5 py-0.5 text-ink-2 hover:bg-hover hover:text-ink max-md:min-h-11 pointer-coarse:min-h-11">
              <span className="text-ink-4">{tx(`chain.${l.kind}`)}</span>
              <span className="mono">{l.ref}</span>
              {l.status && <span className="sr-only">{tx(`${l.kind === "purchase_order" ? "poStatus" : l.kind === "shipment" ? "shipmentStatus" : "status"}.${l.status}`)}</span>}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}

/** A titled card section inside a record tab. */
export function Section({ title, actions, children, className, description, id }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; description?: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn("rounded-card border border-hairline bg-panel", className)}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-2.5 md:px-5">
        <div className="flex min-w-0 flex-col">
          <h2 id={id} className="m-0 text-[14px] font-semibold">
            {title}
          </h2>
          {description && <p className="m-0 text-[12.5px] text-ink-4">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="px-4 py-3 md:px-5">{children}</div>
    </section>
  );
}

/** Label/value pairs in a responsive grid (overview tabs, dialogs). */
export function Facts({ items, className, columns = 3 }: { items: { label: ReactNode; value: ReactNode; hidden?: boolean }[]; className?: string; columns?: 2 | 3 | 4 }) {
  const cols = columns === 2 ? "sm:grid-cols-2" : columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3";
  return (
    <dl className={cn("m-0 grid grid-cols-1 gap-x-6 gap-y-3", cols, className)}>
      {items
        .filter((i) => !i.hidden)
        .map((i, n) => (
          <div key={n} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-[12px] text-ink-4">{i.label}</dt>
            <dd className="m-0 min-w-0 text-[13.5px] text-ink">{i.value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Problems that block an action, in a calm list (send readiness, accept readiness…). */
export function ProblemList({ problems, tone = "warn", className }: { problems: { code: string; message: string }[]; tone?: "warn" | "block"; className?: string }) {
  if (!problems.length) return null;
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-1.5 rounded-control border p-3 text-[13px]", tone === "block" ? "border-block-line bg-block-tint text-block-ink" : "border-warn-line bg-warn-tint text-warn-ink", className)}>
      {problems.map((p) => (
        <li key={p.code + p.message} className="flex gap-2">
          <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-current" />
          <span>{p.message}</span>
        </li>
      ))}
    </ul>
  );
}

/** "12,450.00 USD · 3,200.00 EUR" for per-currency totals (boards never add currencies together). */
export function CurrencyTotals({ totals, className, max = 3 }: { totals: readonly { amount: string; currency: string }[]; className?: string; max?: number }) {
  const shown = useMemo(() => totals.filter((x) => x.amount && x.amount !== "0").slice(0, max), [totals, max]);
  if (!shown.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      {shown.map((x) => (
        <span key={x.currency} className="mono tabular-nums text-ink-3">
          {formatMoneyCompact(x)}
        </span>
      ))}
      {totals.length > max && <span className="text-[12px] text-ink-3">+{totals.length - max}</span>}
    </span>
  );
}

/** Where a dependent listed by a 409 `has_dependents` opens (W-04): the sales list, searched by its number. */
export function salesDependentHref(d: { subject_type: string }, ref: string): string | undefined {
  const base: Record<string, string> = { requirement: "/sales/enquiries", quotation: "/sales/quotations", sales_order: "/sales/orders", shipment: "/shipments", purchase_order: "/purchasing/orders", invoice: "/payments/invoices" };
  const b = base[d.subject_type];
  return b ? `${b}?q=${encodeURIComponent(ref)}` : undefined;
}

/** A quantity as typed (decimals kept), grouped in the workspace's number format: "75,000", "18.400". */
export function qty(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return formatDecimal(String(value), { locale: getLocaleContext().formatLocale });
}

/** Quantity with its unit, tabular. */
export function Qty({ value, unit, className }: { value: string | null | undefined; unit?: string | null; className?: string }) {
  return (
    <span className={cn("mono tabular-nums", className)}>
      {qty(value)}
      {unit ? <span className="ms-1 font-sans text-[0.92em] text-ink-4">{unit}</span> : null}
    </span>
  );
}

/** A table that scrolls sideways on narrow screens: focusable and named, so keyboards can scroll it too. */
export function ScrollX({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn("overflow-x-auto rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus", className)}>
      {children}
    </div>
  );
}

/** A destination as people say it: the port's name ("Mombasa") with its UN/LOCODE on hover, else the country's name. */
export function PlaceName({ port, country, className }: { port: string | null | undefined; country: string | null | undefined; className?: string }) {
  const { data } = usePort(port || null);
  if (port) {
    return (
      <span className={className} title={port}>
        {data?.name ?? port}
        {data?.country_code || country ? (
          <>
            {" "}
            <span className="text-ink-4">· {countryName(data?.country_code ?? country ?? "")}</span>
          </>
        ) : null}
      </span>
    );
  }
  if (country) return <span className={className} title={country}>{countryName(country)}</span>;
  return <NotStated />;
}
