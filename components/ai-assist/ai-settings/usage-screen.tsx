// AIA-06 AI usage and cost meter
"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDate, formatDecimal, formatMoney } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { usePermission } from "@/lib/permissions";
import { budgetLeftToday, useAiUsage, useUpdateUsageSettings, useUsageExportUrl, validateBudget, type AllowanceBehaviour, type MeterView, type UsageRead } from "@/lib/api/ai-admin";
import { Button, RadioGroup, Select, Skeleton, TextInput, useToast } from "@/components/ui";
import { IconAlert, IconDownload, IconPause } from "@/components/ui/icons";
import { ErrorPanel, HiddenForRole } from "@/components/patterns";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { Section } from "../shared";

type T = ReturnType<typeof useT<"purser">>;

function quantity(t: T, unit: MeterView["unit"], value: string): string {
  if (unit === "minute") return t("usage.unit.minute", { count: formatDecimal(value) });
  return t(`usage.unit.${unit}`, { count: Number(value) });
}

/** "120.0" → "120"; keeps real fractions ("12.5"). */
function trimZeros(v: string): string {
  return v.includes(".") ? v.replace(/\.?0+$/, "") : v;
}

/** AI budgets are set and billed in US dollars. */
const BUDGET_CURRENCY = "USD";
const NOT_BILLED = ["shadow_runs", "evals", "regulatory_watch"] as const;
const TONE_BAR = { neutral: "bg-action", warn: "bg-warn", block: "bg-block" } as const;
const TONE_FILL = { neutral: "fill-action/70", warn: "fill-warn/80", block: "fill-block/80" } as const;

/** Daily bars for one meter (a small multiple: same height scale per tile, hairline baseline). */
function Bars({ daily, tone, label, days }: { daily: string[]; tone: MeterView["tone"]; label: string; days: number }) {
  const values = daily.map(Number);
  const max = Math.max(1, ...values);
  if (!values.length) return null;
  // One slot per day of the month, so early in the month the bars stay narrow and start at the left.
  const w = 100 / Math.max(days, values.length);
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={label} className="h-8 w-full">
      <line x1="0" x2="100" y1="27.5" y2="27.5" stroke="currentColor" strokeWidth="0.5" className="text-line" vectorEffect="non-scaling-stroke" />
      {values.map((v, i) => {
        const h = Math.max(0.6, (v / max) * 26);
        return <rect key={i} x={i * w + w * 0.15} y={27 - h} width={w * 0.7} height={h} rx={0.6} className={TONE_FILL[tone]} />;
      })}
    </svg>
  );
}

function MeterTile({ m, daily, days }: { m: MeterView; daily: string[]; days: number }) {
  const t = useT("purser");
  const pct = m.pct ? Math.min(100, Number(m.pct)) : null;
  return (
    <li className="flex flex-col gap-3 rounded-card border border-hairline bg-panel p-4 shadow-raise">
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-[12.5px] font-medium text-ink-3">{t(`usage.meter.${m.meter}`)}</p>
        {m.pct && <span className={cn("text-[12px] font-medium tabular-nums", m.tone === "block" ? "text-block-ink" : m.tone === "warn" ? "text-warn-ink" : "text-ink-4")}>{formatDecimal(m.pct)}%</span>}
      </div>
      <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-ink">{quantity(t, m.unit, m.quantity)}</span>
        {m.allowance && <span className="text-[12.5px] text-ink-4">{t("usage.ofAllowance", { allowance: formatDecimal(trimZeros(m.allowance)) })}</span>}
        {!m.allowance && <span className="text-[12.5px] text-ink-4">{t("usage.unlimited")}</span>}
      </p>
      {pct !== null && (
        <div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t(`usage.meter.${m.meter}`)} className="h-1.5 overflow-hidden rounded-full bg-line">
          <div className={cn("h-full rounded-full transition-[width] duration-500 [transition-timing-function:var(--ease-out-expo)]", TONE_BAR[m.tone])} style={{ width: `${pct}%` }} />
        </div>
      )}
      {!m.distinct && <Bars daily={daily} days={days} tone={m.tone} label={t("usage.dailyLabel", { meter: t(`usage.meter.${m.meter}`) })} />}
      <p className={cn("m-0 mt-auto text-[12px] leading-[17px]", m.projectedOver ? "text-warn-ink" : "text-ink-4")}>
        {m.distinct ? t(m.unit === "container_month" ? "usage.distinctContainers" : "usage.distinct") : t("usage.projected", { value: quantity(t, m.unit, m.projected) })}
        {m.overage !== "0" && Number(m.overage) > 0 && <span className="block text-block-ink">{t("usage.overAllowance", { value: quantity(t, m.unit, m.overage) })}</span>}
      </p>
    </li>
  );
}

function monthOptions(current: string, locale?: string) {
  const [y, mo] = current.split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 1 - i, 1));
    const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return { value, label: formatDate(d, { month: "long", year: "numeric" }, "UTC", locale) };
  });
}

function SettingsForm({ u, canManage }: { u: UsageRead; canManage: boolean }) {
  const t = useT("purser");
  const toast = useToast();
  const errorText = useErrorText();
  const update = useUpdateUsageSettings();
  const [behaviour, setBehaviour] = useState<AllowanceBehaviour>(u.behaviour);
  const [budget, setBudget] = useState(u.daily_budget_usd ?? "");
  const problem = validateBudget(budget);
  const dirty = behaviour !== u.behaviour || (budget.trim() || null) !== (u.daily_budget_usd ? u.daily_budget_usd : null);
  const save = () =>
    update.mutate(
      { behaviour, daily_budget_usd: budget.trim() ? budget.trim() : null },
      { onSuccess: () => toast(t("usage.saved"), { tone: "ok" }), onError: (e) => toast(errorText(e), { tone: "block" }) },
    );
  return (
    <Section id="usage-settings" title={t("usage.settingsTitle")} description={canManage ? t("usage.settingsHint") : t("usage.ownerOnly")}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!problem && dirty) save();
        }}
        className="flex flex-col gap-5 px-5 py-5"
      >
        <RadioGroup
          label={t("usage.behaviourLabel")}
          value={behaviour}
          onChange={setBehaviour}
          disabled={!canManage}
          variant="cards"
          options={[
            { value: "pause", label: t("usage.behaviour.pause"), description: t("usage.behaviourHint.pause") },
            { value: "continue", label: t("usage.behaviour.continue"), description: t("usage.behaviourHint.continue") },
          ]}
        />
        <div className="max-w-[280px]">
          <TextInput
            label={t("usage.budgetLabel")}
            hint={t("usage.budgetHint")}
            value={budget}
            onChange={(val) => setBudget(val)}
            inputMode="decimal"
            disabled={!canManage}
            leading={<span className="text-[12px] text-ink-4">{BUDGET_CURRENCY}</span>}
            error={problem ? t(`usage.budget.${problem}`) : undefined}
          />
        </div>
        {canManage && (
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!dirty || !!problem} loading={update.isPending}>
              {t("usage.saveSettings")}
            </Button>
          </div>
        )}
      </form>
    </Section>
  );
}

export function UsageScreen() {
  const t = useT("purser");
  const canManage = usePermission("tenant:manage");
  const [month, setMonth] = useState<string | undefined>(undefined);
  const usage = useAiUsage(month);
  const u = usage.data;
  const exportUrl = useUsageExportUrl(u?.month ?? month ?? "");
  const months = useMemo(() => (u ? monthOptions(u.month) : []), [u]);
  const left = u ? budgetLeftToday(u) : null;
  useBreadcrumb(t("usage.title"));
  const daily = new Map(u?.meters.map((m) => [m.meter, m.daily]) ?? []);

  return (
    <div data-screen="AIA-06" className="flex flex-1 flex-col">
      <PageHeader
        title={t("usage.title")}
        meta={t("usage.subtitle")}
        crumbs={[{ label: t("switches.title"), href: "/settings/ai" }, { label: t("usage.title") }]}
        actions={
          u ? (
            <>
              <div className="w-48">
                <Select size="sm" label={t("usage.month")} labelHidden value={u.month} onChange={(v) => setMonth(v)} options={months} />
              </div>
              <a href={exportUrl} download={`ai-usage-${u.month}.csv`} className="press inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-panel px-3 text-[13px] font-medium text-ink hover:border-ink-6 hover:text-ink max-md:h-11 pointer-coarse:h-11">
                <IconDownload size={14} />
                {t("usage.export")}
              </a>
            </>
          ) : undefined
        }
      />
      <PageBody>
        {usage.isLoading ? (
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 wide:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <li key={i}>
                <Skeleton className="h-[188px] rounded-card" />
              </li>
            ))}
          </ul>
        ) : usage.error ? (
          <ErrorPanel error={usage.error} onRetry={() => void usage.refetch()} />
        ) : u ? (
          <>
            {u.paused && (
              <div role="status" className="flex items-start gap-3 rounded-card border border-block-line bg-block-tint px-4 py-3 text-[13px] text-block-ink">
                <IconPause size={15} className="mt-0.5 shrink-0" />
                {t("usage.paused")}
              </div>
            )}
            {!u.paused && usage.attention.length > 0 && (
              <div role="status" className="flex flex-col gap-1 rounded-card border border-warn-line bg-warn-tint px-4 py-3 text-[13px] text-warn-ink">
                {usage.attention.map((m) => (
                  <span key={m.meter} className="flex items-center gap-2">
                    <IconAlert size={14} className="shrink-0" />
                    {t("usage.attention", { meter: t(`usage.meter.${m.meter}`), pct: formatDecimal(m.pct ?? "0", 0) })}
                  </span>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-card border border-hairline bg-panel p-4 shadow-raise">
                <p className="m-0 text-[12.5px] text-ink-4">{t("usage.costTitle")}</p>
                <p className="m-0 mt-1 text-[22px] font-semibold tabular-nums tracking-[-0.015em] text-ink">{usage.totalCostUsd ? formatMoney({ amount: usage.totalCostUsd, currency: "USD" }) : <HiddenForRole />}</p>
                <p className="m-0 mt-1 text-[12px] text-ink-4">{t("usage.costHint")}</p>
              </div>
              <div className="rounded-card border border-hairline bg-panel p-4 shadow-raise">
                <p className="m-0 text-[12.5px] text-ink-4">{t("usage.budgetToday")}</p>
                <p className="m-0 mt-1 text-[22px] font-semibold tabular-nums tracking-[-0.015em] text-ink">{left !== null ? formatMoney({ amount: left, currency: "USD" }) : usage.totalCostUsd === null ? <HiddenForRole /> : t("usage.noBudget")}</p>
                {u.daily_budget_usd && <p className="m-0 mt-1 text-[12px] text-ink-4">{t("usage.budgetOf", { amount: formatMoney({ amount: u.daily_budget_usd, currency: "USD" }) })}</p>}
              </div>
              <div className="rounded-card border border-hairline bg-panel p-4 shadow-raise">
                <p className="m-0 text-[12.5px] text-ink-4">{t("usage.period")}</p>
                <p className="m-0 mt-1 text-[22px] font-semibold tabular-nums tracking-[-0.015em] text-ink">{t("usage.dayOf", { day: u.days_elapsed, days: new Date(`${u.period_end}T00:00:00Z`).getUTCDate() })}</p>
                <p className="m-0 mt-1 text-[12px] text-ink-4">{u.behaviour === "pause" ? t("usage.behaviourShort.pause") : t("usage.behaviourShort.continue")}</p>
              </div>
            </div>
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 wide:grid-cols-3">
              {usage.meters.map((m) => (
                <MeterTile key={m.meter} m={m} daily={daily.get(m.meter) ?? []} days={new Date(`${u.period_end}T00:00:00Z`).getUTCDate()} />
              ))}
            </ul>
            {u.not_billed.length > 0 && (
              <Section id="not-billed" title={t("usage.notBilled")} description={t("usage.notBilledHint")}>
                <ul className="m-0 flex list-none flex-col divide-y divide-line-soft p-0">
                  {u.not_billed.map((n) => (
                    <li key={n.label} className="flex items-center justify-between gap-3 px-5 py-3 text-[13px]">
                      <span className="text-ink-2">{NOT_BILLED.includes(n.label as (typeof NOT_BILLED)[number]) ? t(`usage.notBilledKind.${n.label as (typeof NOT_BILLED)[number]}`) : n.label}</span>
                      <span className="tabular-nums text-ink-3">{quantity(t, n.unit, n.quantity)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <SettingsForm key={u.month} u={u} canManage={canManage} />
          </>
        ) : null}
      </PageBody>
    </div>
  );
}
