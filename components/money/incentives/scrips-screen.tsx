"use client";

// INC-03 Duty credit scrips — balance and expiry; transfer (sell) or use against imports.
import { useBreadcrumb } from "@/components/shell/shell-context";
import { useMemo, useState } from "react";
import { DataTable, DateText, ListPage, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { Button, Callout, DateInput, MoneyInput, Select, TextInput, useToast } from "@/components/ui";
import { realisedPct, scripProblem, useCreateScrip, useScrips, useTransferScrip, useUtiliseScrip, type Scrip, type ScripStatus } from "@/lib/api/incentives";
import * as D from "@/lib/api/payments/decimal";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { formatDate } from "@/lib/format";
import { moneyLabel, Dialog, Amount, IncentiveTabs, TableMoney, Meter, StatusPill, useHomePack, useMoneyAccess, useMoneyT, useProceedsT, useSetParams, useUrlFlag, useWorkspaceDay } from "../shared";

const STATUSES: ScripStatus[] = ["active", "partly_used", "used", "transferred", "expired"];
const tone = (s: ScripStatus) => (s === "active" ? "ok" : s === "partly_used" ? "info" : s === "expired" ? "block" : "neutral");

export function ScripsScreen() {
  const t = useProceedsT();
  useBreadcrumb(t("scrip.title"));
  const { canWrite } = useMoneyAccess();
  const { today } = useWorkspaceDay();
  const q = useScrips();
  const [creating] = useUrlFlag("new");
  const setParams = useSetParams();
  const [acting, setActing] = useState<{ s: Scrip; kind: "utilise" | "transfer" } | null>(null);

  const fields = useMemo<FilterField<Scrip>[]>(
    () => [
      { id: "status", label: t("scrip.statusLabel"), type: "enum", options: STATUSES.map((s) => ({ value: s, label: t(`scrip.status.${s}`) })), value: (r) => r.status },
      { id: "expires_on", label: t("scrip.expires"), type: "date", value: (r) => r.expires_on },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "usable", label: t("scrip.quick.usable"), clauses: [{ field: "status", op: "in", values: ["active", "partly_used"] }] },
      { id: "expiring", label: t("scrip.quick.expiring"), clauses: [{ field: "expires_on", op: "next_days", values: ["60"] }] },
    ],
    [t],
  );
  const list = useListState<Scrip>({ page: "scrips", fields, quickFilters: quick, defaults: { sort: [{ id: "expires_on", desc: false }] } });
  const rows = useMemo(() => list.apply(q.data?.items ?? [], { search: (r) => [r.number, r.programme_name].join(" ") }), [list, q.data]);

  const columns = useMemo<TableColumn<Scrip>[]>(
    () => [
      { id: "number", header: t("scrip.number"), kind: "ref", width: 210, hideable: false, value: (r) => r.number, cell: (r) => <span className="mono text-[12.5px] font-medium">{r.number}</span>, card: "title" },
      { id: "programme", width: 130, header: t("scrip.programme"), value: (r) => r.programme_name, card: "subtitle" },
      { id: "issued_on", hidden: true, header: t("scrip.issued"), kind: "date", value: (r) => r.issued_on, cell: (r) => <DateText value={r.issued_on} />, card: "hidden" },
      {
        id: "expires_on",
        header: t("scrip.expires"),
        kind: "date",
        value: (r) => r.expires_on,
        cell: (r) => {
          const days = Math.round((Date.parse(r.expires_on) - Date.parse(today)) / 86_400_000);
          const live = r.status === "active" || r.status === "partly_used";
          return (
            <span className="flex flex-col leading-tight">
              <DateText value={r.expires_on} />
              {live && <span className={cn("text-[11.5px] font-medium", days < 0 ? "text-block-ink" : days <= 30 ? "text-block-ink" : days <= 60 ? "text-warn-ink" : "text-ink-4")}>{days < 0 ? t("scrip.expired") : t("scrip.daysLeft", { count: days })}</span>}
            </span>
          );
        },
        card: "meta",
      },
      { id: "face", header: t("scrip.face"), kind: "money", money: (r) => (r.amounts_visible ? { amount: r.face_value, currency: r.currency } : null), card: "hidden" },
      { id: "used", hidden: true, header: t("scrip.utilised"), kind: "money", money: (r) => (r.amounts_visible ? { amount: r.utilised_amount, currency: r.currency } : null), card: "hidden" },
      { id: "transferred", header: t("scrip.transferred"), kind: "money", money: (r) => (r.amounts_visible ? { amount: r.transferred_amount, currency: r.currency } : null), hidden: true, card: "hidden" },
      {
        id: "balance",
        width: 150,
        header: t("scrip.balance"),
        kind: "money",
        money: (r) => (r.amounts_visible ? { amount: r.balance_amount, currency: r.currency } : null),
        cell: (r) => (
          <span className="flex w-28 flex-col items-end gap-1">
            <TableMoney amount={r.balance_amount} currency={r.currency} visible={r.amounts_visible} className="font-medium" />
            <Meter pct={D.isPositive(r.face_value) ? Number(D.share(r.balance_amount, r.face_value, 1)) : 0} label={t("scrip.balance")} tone={tone(r.status) === "block" ? "block" : "ok"} />
          </span>
        ),
        sum: true,
        card: "meta",
      },
      { id: "status", header: t("scrip.statusLabel"), kind: "status", value: (r) => r.status, cell: (r) => <StatusPill tone={tone(r.status)}>{t(`scrip.status.${r.status}`)}</StatusPill>, card: "badge" },
    ],
    [t, today],
  );

  return (
    <>
      <ListPage
        list={list}
        screen="INC-03"
        title={t("scrip.title")}
        noun={t("scrip.noun")}
        meta={<IncentiveTabs />}
        count={rows.length}
        archivable={false}
        primaryAction={canWrite ? { label: t("scrip.add"), onClick: () => setParams({ new: "1" }), shortcut: "C" } : null}
        sortOptions={[
          { id: "expires_on", label: t("scrip.expires") },
          { id: "balance", label: t("scrip.balance") },
        ]}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("scrip.emptyTitle"), body: t("scrip.emptyBody") }}
      >
        <DataTable
          label={t("scrip.title")}
          list={list}
          rows={rows}
          columns={columns}
          getRowId={(r) => r.id}
          sorting="client"
          rowMuted={(r) => r.status === "expired" || r.status === "used" || r.status === "transferred"}
          rowActions={(r) =>
            canWrite && D.isPositive(r.balance_amount) && r.status !== "expired"
              ? [
                  { id: "utilise", label: t("scrip.utilise"), onSelect: () => setActing({ s: r, kind: "utilise" }) },
                  { id: "transfer", label: t("scrip.transfer"), onSelect: () => setActing({ s: r, kind: "transfer" }) },
                ]
              : []
          }
          onRowOpen={(r) => (canWrite && D.isPositive(r.balance_amount) && r.status !== "expired" ? setActing({ s: r, kind: "utilise" }) : undefined)}
          persistKey="money-scrips"
        />
      </ListPage>
      {acting && <ScripActionDialog scrip={acting.s} kind={acting.kind} onClose={() => setActing(null)} />}
      <AddScripDialog open={!!creating} onClose={() => setParams({ new: null })} />
    </>
  );
}

function ScripActionDialog({ scrip: s, kind, onClose }: { scrip: Scrip; kind: "utilise" | "transfer"; onClose: () => void }) {
  const t = useProceedsT();
  const tm = useMoneyT();
  const errorText = useErrorText();
  const toast = useToast();
  const { today } = useWorkspaceDay();
  const utilise = useUtiliseScrip();
  const transfer = useTransferScrip();
  const [amount, setAmount] = useState(s.balance_amount);
  const [ref, setRef] = useState("");
  const [price, setPrice] = useState("");
  const [on, setOn] = useState<string | null>(today);
  const [error, setError] = useState<string | null>(null);
  const body = kind === "utilise" ? { amount, reference: ref, on } : { amount, counterparty: ref, price, on };
  const p = amount ? scripProblem(s, body, today) : null;
  const ready = !!amount && !!ref.trim() && (kind === "utilise" || !!price);
  const busy = utilise.isPending || transfer.isPending;
  async function submit() {
    if (!ready || p) return;
    setError(null);
    try {
      if (kind === "utilise") await utilise.mutateAsync({ id: s.id, version: s.version, body: { amount, reference: ref.trim(), on } });
      else await transfer.mutateAsync({ id: s.id, version: s.version, body: { amount, counterparty: ref.trim(), price, on } });
      toast(kind === "utilise" ? t("scrip.utilised_toast") : t("scrip.transferred_toast"), { tone: "ok" });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={kind === "utilise" ? t("scrip.utiliseTitle", { number: s.number }) : t("scrip.transferTitle", { number: s.number })}
      description={t("scrip.balanceLeft", { amount: moneyLabel(s.balance_amount, s.currency), date: formatDate(s.expires_on, { day: "numeric", month: "short", year: "numeric" }) })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={busy} disabled={!ready || !!p}>
            {kind === "utilise" ? t("scrip.utilise") : t("scrip.transfer")}
          </Button>
        </>
      }
    >
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <MoneyInput label={t("scrip.amount")} required currencyLocked value={{ amount, currency: s.currency }} onChange={(m) => setAmount(m.amount)} />
        <TextInput label={kind === "utilise" ? t("scrip.billOfEntry") : t("scrip.buyer")} required mono={kind === "utilise"} value={ref} onChange={setRef} />
        {kind === "transfer" && (
          <MoneyInput
            label={t("scrip.price")}
            required
            currencyLocked
            value={{ amount: price, currency: s.currency }}
            onChange={(m) => setPrice(m.amount)}
            hint={price && amount && D.isPositive(amount) ? t("scrip.realisedPct", { pct: realisedPct(amount, price) }) : undefined}
          />
        )}
        <DateInput label={t("scrip.on")} value={on} onChange={setOn} max={today} />
        {p && <Callout tone="block">{tm(`rules.${p.key}`, p.params ?? {})}</Callout>}
        {error && <Callout tone="block">{error}</Callout>}
      </form>
    </Dialog>
  );
}

function AddScripDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useProceedsT();
  const errorText = useErrorText();
  const pack = useHomePack();
  const { today, baseCurrency } = useWorkspaceDay();
  const create = useCreateScrip();
  const [number, setNumber] = useState("");
  const [programme, setProgramme] = useState("");
  const [face, setFace] = useState("");
  const [issued, setIssued] = useState<string | null>(today);
  const [expires, setExpires] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setNumber("");
      setProgramme(pack.programmes[0]?.code ?? "");
      setFace("");
      setIssued(today);
      setExpires(null);
      setError(null);
    }
  }
  const ready = number.trim() && programme && face && issued && expires;
  async function submit() {
    if (!ready) return;
    setError(null);
    try {
      await create.mutateAsync({ number: number.trim(), programme_code: programme, currency: baseCurrency, face_value: face, issued_on: issued!, expires_on: expires! });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={t("scrip.add")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={create.isPending} disabled={!ready}>
            {t("scrip.addConfirm")}
          </Button>
        </>
      }
    >
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <TextInput label={t("scrip.number")} required mono value={number} onChange={setNumber} />
        <Select label={t("scrip.programme")} required value={programme} onChange={setProgramme} options={pack.programmes.map((p) => ({ value: p.code, label: p.name }))} />
        <MoneyInput label={t("scrip.face")} required currencyLocked value={{ amount: face, currency: baseCurrency }} onChange={(m) => setFace(m.amount)} />
        <div className="grid grid-cols-2 gap-3">
          <DateInput label={t("scrip.issued")} required value={issued} onChange={setIssued} />
          <DateInput label={t("scrip.expires")} required value={expires} onChange={setExpires} min={issued ?? undefined} />
        </div>
        {error && <Callout tone="block">{error}</Callout>}
      </form>
    </Dialog>
  );
}
