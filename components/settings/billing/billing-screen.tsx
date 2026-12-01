"use client";

// SET-16 Billing and plan: plan, seats and usage meters, payment method, invoices. Owner only.
import { extraSeatCost, extraSeats, trialDaysLeft, usagePct, usageTone, type BillingOverview } from "@/lib/api/billing";
import { useBilling, useBillingInvoices } from "@/lib/api/billing/hooks";
import { MoneyText } from "@/components/patterns";
import { Button, Callout, StatusLabel } from "@/components/ui";
import { IconDownload } from "@/components/ui/icons";
import { formatDate, formatNumber } from "@/lib/format";
import { DATE_Y, Meter, Panel, PanelHead, QueryGate, SettingsPage, useSettingsT } from "../kit";

export function BillingScreen() {
  const { t } = useSettingsT();
  const q = useBilling();
  return (
    <SettingsPage screen="SET-16" title={t("sections.billing.label")} description={t("billing.intro")}>
      <QueryGate query={q} skeleton={<div className="skeleton h-[420px] rounded-card" />}>
        {() => <Overview b={q.data!} />}
      </QueryGate>
      <Invoices />
    </SettingsPage>
  );
}

function Overview({ b }: { b: BillingOverview }) {
  const { t, tx } = useSettingsT();
  const trial = b.status === "trialing" ? trialDaysLeft(b) : null;
  const seatsPct = usagePct(b.seats.used, b.seats.included);
  const shipPct = usagePct(b.usage.shipments_used, b.usage.shipments_included);
  const aiPct = usagePct(b.usage.ai_runs_used, b.usage.ai_runs_included);
  const extra = extraSeats(b);
  return (
    <>
      {trial !== null && <Callout tone={trial <= 3 ? "warn" : "info"} title={t("billing.trial", { count: trial })}>{t("billing.trialBody")}</Callout>}
      {b.status === "past_due" && <Callout tone="block" title={t("billing.pastDue")}>{t("billing.pastDueBody")}</Callout>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel as="section" aria-labelledby="plan-h" className="flex flex-col gap-3 p-5">
          <div className="eyebrow text-ink-4">{t("billing.currentPlan")}</div>
          <div className="flex items-baseline gap-2">
            <h2 id="plan-h" className="m-0 text-[22px] font-semibold tracking-[-0.01em] text-ink">
              {b.plan.name}
            </h2>
            <StatusLabel tone={b.status === "active" ? "ok" : b.status === "past_due" ? "block" : "warn"}>{tx(`billing.status.${b.status}`)}</StatusLabel>
          </div>
          <p className="m-0 text-[13.5px] text-ink-2">
            <MoneyText value={b.plan.price} /> {tx(`billing.per.${b.plan.interval}`)}
            {b.renews_at && <span className="text-ink-4"> · {t("billing.renews", { date: formatDate(b.renews_at, DATE_Y) })}</span>}
          </p>
          <dl className="m-0 mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-ink-4">{t("billing.paymentMethod")}</dt>
            <dd className="m-0 text-ink-2">{b.payment_method ? t("billing.card", { brand: b.payment_method.brand, last4: b.payment_method.last4, expires: b.payment_method.expires }) : t("common.notStated")}</dd>
            <dt className="text-ink-4">{t("billing.email")}</dt>
            <dd className="m-0 truncate text-ink-2">{b.billing_email}</dd>
          </dl>
          <p className="m-0 mt-auto pt-2 text-[12px] text-ink-4">{t("billing.changePlan")}</p>
        </Panel>
        <Panel as="section" aria-labelledby="usage-h" className="flex flex-col gap-4 p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="usage-h" className="m-0 text-[14px] font-semibold text-ink">
              {t("billing.usage")}
            </h2>
            <span className="text-[12px] text-ink-4">{t("billing.period", { from: formatDate(b.usage.period_start), to: formatDate(b.usage.period_end) })}</span>
          </div>
          <UsageRow label={t("billing.seats")} value={t("billing.ofIncluded", { used: b.seats.used, included: b.seats.included })} pct={seatsPct} note={extra ? t("billing.extraSeats", { count: extra }) : undefined} extra={extra ? <MoneyText value={extraSeatCost(b)} /> : null} />
          <UsageRow label={t("billing.shipments")} value={t("billing.ofIncluded", { used: b.usage.shipments_used, included: b.usage.shipments_included })} pct={shipPct} />
          <UsageRow label={t("billing.aiRuns")} value={t("billing.ofIncluded", { used: formatNumber(b.usage.ai_runs_used), included: formatNumber(b.usage.ai_runs_included) })} pct={aiPct} note={t("billing.aiNote")} />
        </Panel>
      </div>
    </>
  );
}

function UsageRow({ label, value, pct, note, extra }: { label: string; value: string; pct: number; note?: string; extra?: React.ReactNode }) {
  const tone = usageTone(pct);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular text-ink-2">{value}</span>
      </div>
      <Meter value={pct} max={100} tone={tone === "ok" ? "neutral" : tone} label={label} />
      {(note || extra) && (
        <div className="flex items-baseline justify-between gap-3 text-[12px] text-ink-4">
          <span>{note}</span>
          {extra}
        </div>
      )}
    </div>
  );
}

function Invoices() {
  const { t, tx } = useSettingsT();
  const q = useBillingInvoices();
  return (
    <Panel as="section" aria-labelledby="inv-h" className="overflow-hidden">
      <PanelHead title={<span id="inv-h">{t("billing.invoices")}</span>} />
      {q.query.isPending ? (
        <div className="skeleton m-4 h-24 rounded-control" />
      ) : q.items.length === 0 ? (
        <p className="m-0 px-4 py-6 text-[13px] text-ink-4">{t("billing.noInvoices")}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-hairline p-0">
          {q.items.map((i) => (
            <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[160px_minmax(0,1fr)_140px_110px_auto]">
              <span className="mono text-[13px] text-ink">{i.number}</span>
              <span className="text-[13px] text-ink-3 max-sm:order-3">{/^\d{4}-\d{2}$/.test(i.period) ? formatDate(`${i.period}-15`, { month: "long", year: "numeric" }) : i.period}</span>
              <span className="text-end text-[13px] max-sm:order-2">
                <MoneyText value={i.amount} />
              </span>
              <StatusLabel tone={i.status === "paid" ? "ok" : i.status === "open" ? "warn" : "neutral"} className="max-sm:order-4">
                {tx(`billing.invoiceStatus.${i.status}`)}
              </StatusLabel>
              {i.pdf_url ? (
                <a href={i.pdf_url} download className="inline-flex h-8 items-center gap-1.5 justify-self-end rounded-control px-2 text-[12.5px] text-action hover:bg-subtle max-sm:order-5 max-md:h-11" aria-label={t("billing.downloadInvoice", { number: i.number })}>
                  <IconDownload size={13} />
                  PDF
                </a>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      )}
      {q.hasMore && (
        <div className="border-t border-line-soft p-3 text-center">
          <Button size="sm" variant="ghost" loading={q.isLoadingMore} onClick={() => q.loadMore()}>
            {t("billing.olderInvoices")}
          </Button>
        </div>
      )}
    </Panel>
  );
}
