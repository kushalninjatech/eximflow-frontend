"use client";

// REM-01 Reminders — due and overdue invoices, the next reminder for each, and the history.
import { useBreadcrumb } from "@/components/shell/shell-context";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DataTable, ListPage, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { subjectHref } from "@/components/shell/subject-links";
import { Banner, Button, IconSettings, PartyChip, RefChip, Tooltip, useToast } from "@/components/ui";
import { useDraftReminder, useReminderList, type ReminderListItem } from "@/lib/api/invoices";
import { useAiFeature } from "@/lib/api/me";
import { useCustomers, usePaymentSettings } from "@/lib/api/payments";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { formatDate } from "@/lib/format";
import { PaymentSettingsDialog } from "../settings-dialog";
import { MoneyTabs, TableMoney, StatusPill, inValues, useMoneyAccess, useMoneyT, useFittedColumns } from "../shared";

export function RemindersScreen() {
  const t = useMoneyT();
  useBreadcrumb(t("reminder.title"));
  const { canWrite } = useMoneyAccess();
  const customers = useCustomers();
  const settings = usePaymentSettings();
  const collections = useAiFeature("collections");
  const draft = useDraftReminder();
  const toast = useToast();
  const errorText = useErrorText();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fields = useMemo<FilterField<ReminderListItem>[]>(
    () => [
      { id: "state", label: t("reminder.stateLabel"), type: "enum", options: [{ value: "due", label: t("reminder.due") }, { value: "overdue", label: t("reminder.overdue") }], value: (r) => r.state },
      { id: "customer", label: t("invoice.customer"), type: "ref", param: "customer_id", options: (customers.data ?? []).map((c) => ({ value: c.id, label: c.name })), value: (r) => r.invoice.customer_id },
      { id: "next", label: t("reminder.nextLabel"), type: "enum", options: (["courtesy", "friendly", "firm", "final"] as const).map((k) => ({ value: k, label: t(`reminder.tone.${k}`) })), value: (r) => r.next_tone },
    ],
    [t, customers.data],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "overdue", label: t("reminder.overdue"), clauses: [{ field: "state", op: "in", values: ["overdue"] }] },
      { id: "due", label: t("reminder.due"), clauses: [{ field: "state", op: "in", values: ["due"] }] },
    ],
    [t],
  );
  const list = useListState<ReminderListItem>({ page: "reminders", fields, quickFilters: quick, defaults: { sort: [{ id: "days", desc: true }] } });
  const state = inValues(list.clauses, "state");
  const reminders = useReminderList({ state: state?.length === 1 ? (state[0] as "due" | "overdue") : undefined, customer_id: inValues(list.clauses, "customer")?.[0], due_within_days: 7, limit: 100 });
  const rows = useMemo(() => list.apply(reminders.items, { search: (r) => [r.invoice.ref, r.invoice.customer_name].join(" ") }), [list, reminders.items]);

  async function draftOne(r: ReminderListItem) {
    setBusyId(r.invoice.id);
    try {
      const out = await draft.mutateAsync({ invoiceId: r.invoice.id });
      toast(t("invoice.reminderDrafted", { tone: out.reminder.tone_label }), { tone: "ok", description: t("reminder.approvalNote") });
    } catch (e) {
      toast(errorText(e), { tone: "block" });
    } finally {
      setBusyId(null);
    }
  }

  const whyNot = (r: ReminderListItem): string | null => {
    if (r.can_draft) return null;
    if (r.last_reminder?.approval_status === "pending") return t("invoice.reminderAlreadyWaiting");
    if (settings.data && !settings.data.reminders_enabled) return t("reminder.disabled");
    return r.state === "due" ? t("rules.reminder_not_due") : t("reminder.tooSoon", { days: settings.data?.reminder_min_gap_days ?? 7 });
  };

  const columns = useMemo<TableColumn<ReminderListItem>[]>(
    () => [
      { id: "ref", header: t("invoice.ref"), kind: "ref", width: 156, hideable: false, value: (r) => r.invoice.ref, cell: (r) => <RefChip value={r.invoice.ref ?? ""} href={`/payments/invoices/${r.invoice.id}`} />, card: "title" },
      { id: "customer", header: t("invoice.customer"), kind: "party", minWidth: 150, value: (r) => r.invoice.customer_name, cell: (r) => <PartyChip name={r.invoice.customer_name ?? ""} size="sm" />, card: "subtitle" },
      {
        id: "days",
        header: t("reminder.when"),
        kind: "number",
        width: 130,
        value: (r) => r.days_overdue,
        cell: (r) => (
          <span className={cn("text-[13px] font-medium tabular-nums", r.days_overdue > 30 ? "text-block-ink" : r.days_overdue > 0 ? "text-warn-ink" : "text-ink-3")}>
            {r.days_overdue > 0 ? t("reminder.daysLate", { count: r.days_overdue }) : r.days_overdue === 0 ? t("reminder.dueToday") : t("reminder.dueIn", { count: -r.days_overdue })}
          </span>
        ),
        card: "subtitle",
      },
      { id: "outstanding", header: t("invoice.outstanding"), kind: "money", money: (r) => (r.invoice.outstanding_amount ? { amount: r.invoice.outstanding_amount, currency: r.invoice.currency } : null), cell: (r) => <TableMoney amount={r.invoice.outstanding_amount} currency={r.invoice.currency} visible={r.invoice.amounts_visible} />, sum: true, card: "meta" },
      {
        id: "last",
        header: t("reminder.last"),
        width: 190,
        value: (r) => r.last_reminder?.drafted_on ?? null,
        cell: (r) =>
          r.last_reminder ? (
            <span className="flex flex-col leading-tight">
              <span className="text-[13px]">{t(`reminder.tone.${r.last_reminder.tone}`)}</span>
              <span className="text-[11.5px] text-ink-4">
                {formatDate(r.last_reminder.drafted_on)}
                {r.last_reminder.approval_status && (
                  <>
                    {" · "}
                    {r.last_reminder.approval_id ? (
                      <Link href={subjectHref("approval", r.last_reminder.approval_id) ?? "/approvals"} className={cn("hover:underline", r.last_reminder.approval_status === "pending" && "font-medium text-warn-ink")}>
                        {t(`reminder.approval.${r.last_reminder.approval_status as "pending"}`)}
                      </Link>
                    ) : (
                      t(`reminder.approval.${r.last_reminder.approval_status as "pending"}`)
                    )}
                  </>
                )}
              </span>
            </span>
          ) : (
            <span className="text-ink-4">{t("reminder.none")}</span>
          ),
        card: "hidden",
      },
      { id: "count", header: t("reminder.countLabel"), kind: "number", width: 90, value: (r) => r.reminders_count, cell: (r) => <span className="tabular-nums text-ink-3">{r.reminders_count}</span>, hidden: true, card: "hidden" },
      {
        id: "next",
        header: t("reminder.nextLabel"),
        kind: "status",
        value: (r) => r.next_tone,
        cell: (r) => (r.next_tone ? <StatusPill tone={r.next_tone === "final" ? "block" : r.next_tone === "firm" ? "warn" : "info"}>{t(`reminder.tone.${r.next_tone}`)}</StatusPill> : <span className="text-ink-5">—</span>),
        card: "badge",
      },
      {
        id: "action",
        header: t("reminder.action"),
        width: 104,
        sortable: false,
        hideable: false,
        value: () => null,
        cell: (r) => {
          if (!canWrite) return null;
          const reason = whyNot(r);
          const btn = (
            <Button size="sm" variant={reason ? "secondary" : "action"} disabled={!!reason} loading={busyId === r.invoice.id} onClick={(e) => (e.stopPropagation(), void draftOne(r))}>
              {r.last_reminder?.approval_status === "pending" ? t("reminder.waiting") : t("reminder.draft")}
            </Button>
          );
          return reason ? (
            <Tooltip content={reason}>
              <span tabIndex={0} className="inline-flex">
                {btn}
              </span>
            </Tooltip>
          ) : (
            btn
          );
        },
        card: "subtitle",
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draft helpers are stable enough for the cell renderers
    [t, canWrite, busyId, settings.data],
  );
  const fitted = useFittedColumns(columns, ["count", "last", "next"]);

  return (
    <>
      <ListPage
        list={list}
        screen="REM-01"
        title={t("reminder.title")}
        noun={t("reminder.noun")}
        meta={<MoneyTabs />}
        count={rows.length}
        archivable={false}
        moreActions={canWrite ? [{ id: "settings", label: t("settings.title"), icon: <IconSettings size={14} />, onSelect: () => setSettingsOpen(true) }] : []}
        sortOptions={[
          { id: "days", label: t("reminder.when") },
          { id: "outstanding", label: t("invoice.outstanding") },
        ]}
        loading={reminders.query.isLoading}
        error={reminders.query.error}
        onRetry={() => reminders.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("reminder.emptyTitle"), body: t("reminder.emptyBody") }}
      >
        <div className="flex flex-col gap-3">
          <Banner tone="info">{collections.enabled ? t("reminder.approvalNoteAi") : t("reminder.approvalNote")}</Banner>
          {settings.data && !settings.data.reminders_enabled && <Banner tone="warn">{t("reminder.disabledBanner")}</Banner>}
          <DataTable label={t("reminder.title")} list={list} rows={rows} columns={fitted} getRowId={(r) => r.invoice.id} sorting="client" rowHref={(r) => `/payments/invoices/${r.invoice.id}?tab=reminders`} hasMore={reminders.hasMore} loadingMore={reminders.isLoadingMore} onLoadMore={reminders.loadMore} persistKey="money-reminders" />
        </div>
      </ListPage>
      <PaymentSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} focus="reminders" />
    </>
  );
}
