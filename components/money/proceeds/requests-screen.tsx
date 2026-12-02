"use client";

// RLS-05 Extension or write-off request — ask the bank for more time, or to write off / reduce an unrealised amount.
import { useBreadcrumb } from "@/components/shell/shell-context";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DataTable, DateText, ListPage, NotStated, useListState, type FilterField, type TableColumn } from "@/components/patterns";
import { subjectHref } from "@/components/shell/subject-links";
import { Banner, Button, Callout, DateInput, MoneyInput, MultiSelect, Segmented, TextInput, Textarea, useToast } from "@/components/ui";
import {
  REQUEST_TRANSITIONS,
  realisationRequestProblem,
  useCreateRealisationRequest,
  useRealisationRequests,
  useRealisations,
  useUpdateRealisationRequest,
  type RealisationRequest,
  type RealisationRequestKind,
  type RealisationRequestStatus,
} from "@/lib/api/proceeds";
import { packTerm } from "@/lib/packs";
import { useErrorText } from "@/lib/i18n/errors";
import { Dialog, Amount, ProceedsTabs, StatusPill, useHomePack, useMoneyAccess, useMoneyT, useProceedsT, useSetParams, useUrlFlag, useWorkspaceDay, useFittedColumns } from "../shared";
import { NoScheme } from "./realisation-screen";

const STATUSES: RealisationRequestStatus[] = ["draft", "sent", "approved", "rejected", "withdrawn"];
const tone = (s: RealisationRequestStatus) => (s === "approved" ? "ok" : s === "rejected" ? "block" : s === "sent" ? "info" : s === "draft" ? "warn" : "neutral");

export function RequestsScreen() {
  const t = useProceedsT();
  const pack = useHomePack();
  if (!pack.loading && !pack.realises) return <NoScheme screen="RLS-05" title={t("request.title")} />;
  return <Requests />;
}

function Requests() {
  const t = useProceedsT();
  useBreadcrumb(t("request.title"));
  const pack = useHomePack();
  const { canWrite } = useMoneyAccess();
  const [creating] = useUrlFlag("new");
  const [preselect] = useUrlFlag("realisation");
  const setParams = useSetParams();
  const [deciding, setDeciding] = useState<{ r: RealisationRequest; to: RealisationRequestStatus } | null>(null);
  const q = useRealisationRequests();
  const declaration = packTerm(pack.code, "exportDeclaration", pack.pack);

  const fields = useMemo<FilterField<RealisationRequest>[]>(
    () => [
      { id: "status", label: t("request.statusLabel"), type: "enum", options: STATUSES.map((s) => ({ value: s, label: t(`request.status.${s}`) })), value: (r) => r.status },
      { id: "kind", label: t("request.kindLabel"), type: "enum", options: (["extension", "write_off", "reduction"] as const).map((k) => ({ value: k, label: t(`request.kind.${k}`) })), value: (r) => r.kind },
    ],
    [t],
  );
  const list = useListState<RealisationRequest>({ page: "realisation-requests", fields, defaults: { sort: [{ id: "created_at", desc: true }] } });
  const rows = useMemo(() => list.apply(q.data?.items ?? [], { search: (r) => [r.ref, r.reason, ...r.declaration_refs].join(" ") }), [list, q.data]);

  const columns = useMemo<TableColumn<RealisationRequest>[]>(
    () => [
      { id: "ref", header: t("request.ref"), kind: "ref", width: 140, hideable: false, value: (r) => r.ref, cell: (r) => <span className="mono text-[12.5px] font-medium">{r.ref}</span>, card: "title" },
      { id: "kind", header: t("request.kindLabel"), value: (r) => r.kind, cell: (r) => t(`request.kind.${r.kind}`), card: "subtitle" },
      { id: "declarations", header: declaration, value: (r) => r.declaration_refs.join(", "), cell: (r) => (r.declaration_refs.length ? <span className="mono text-[12px] text-ink-3">{r.declaration_refs.join(", ")}</span> : <NotStated />), card: "hidden" },
      {
        id: "asked",
        header: t("request.asked"),
        value: (r) => r.requested_date ?? r.amount,
        cell: (r) => (r.kind === "extension" ? <DateText value={r.requested_date} /> : <Amount amount={r.amount} currency={r.currency} />),
        card: "meta",
      },
      { id: "created_at", header: t("request.createdOn"), kind: "date", value: (r) => r.created_at, cell: (r) => <DateText value={r.created_at} />, card: "hidden" },
      { id: "status", header: t("request.statusLabel"), kind: "status", value: (r) => r.status, cell: (r) => <StatusPill tone={tone(r.status)}>{t(`request.status.${r.status}`)}</StatusPill>, card: "badge" },
    ],
    [t, declaration],
  );
  const fitted = useFittedColumns(columns, ["created_at", "declarations"]);

  return (
    <>
      <ListPage
        list={list}
        screen="RLS-05"
        title={t("request.title")}
        noun={t("request.noun")}
        meta={<ProceedsTabs />}
        count={rows.length}
        archivable={false}
        primaryAction={canWrite ? { label: t("request.new"), onClick: () => setParams({ new: "1" }), shortcut: "C" } : null}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("request.emptyTitle"), body: t("request.emptyBody"), primary: canWrite ? { label: t("request.new"), onClick: () => setParams({ new: "1" }) } : null }}
      >
        <div className="flex flex-col gap-3">
          <Banner tone="info">{t("request.letterNote")}</Banner>
          <DataTable
            label={t("request.title")}
            list={list}
            rows={rows}
            columns={fitted}
            getRowId={(r) => r.id}
            sorting="client"
            rowActions={(r) => [
              ...(r.letter_document_id ? [{ id: "letter", label: t("request.openLetter"), href: `/print/bank-letter/${r.id}` }] : []),
              ...(r.approval_id && r.status === "draft" ? [{ id: "approval", label: t("request.openApproval"), href: subjectHref("approval", r.approval_id) ?? "/approvals" }] : []),
              ...(canWrite
                ? REQUEST_TRANSITIONS[r.status].map((to) => ({ id: to, label: t(`request.to.${to}`), tone: to === "withdrawn" ? ("danger" as const) : undefined, onSelect: () => setDeciding({ r, to }) }))
                : []),
            ]}
            persistKey="money-realisation-requests"
          />
        </div>
      </ListPage>
      <NewRequestDialog open={!!creating} preselect={preselect} onClose={() => setParams({ new: null, realisation: null })} />
      {deciding && <DecideDialog request={deciding.r} to={deciding.to} onClose={() => setDeciding(null)} />}
    </>
  );
}

function NewRequestDialog({ open, preselect, onClose }: { open: boolean; preselect?: string | null; onClose: () => void }) {
  const t = useProceedsT();
  const tm = useMoneyT();
  const errorText = useErrorText();
  const toast = useToast();
  const pack = useHomePack();
  const realisations = useRealisations({ status: ["open"], limit: 200 }, { enabled: open });
  const create = useCreateRealisationRequest();
  const [kind, setKind] = useState<RealisationRequestKind>("extension");
  const [ids, setIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setKind("extension");
      setIds(preselect ? [preselect] : []);
      setReason("");
      setDate(null);
      setAmount("");
      setTouched(false);
      setError(null);
    }
  }
  const declaration = packTerm(pack.code, "exportDeclaration", pack.pack);
  const targets = realisations.items.filter((r) => ids.includes(r.id));
  const currency = targets[0]?.currency ?? "USD";
  const body = { kind, realisation_ids: ids, reason, requested_date: kind === "extension" ? date : null, amount: kind === "extension" ? null : amount || null };
  const p = realisationRequestProblem(body, targets);
  const err = (f: string) => (touched && p?.field === f ? tm(`rules.${p.key}`, p.params ?? {}) : undefined);

  async function submit() {
    setTouched(true);
    if (p) return;
    setError(null);
    try {
      const r = await create.mutateAsync(body);
      toast(t("request.createdToast", { ref: r.ref }), { tone: "ok", description: t("request.letterNote") });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={t("request.new")}
      description={t("request.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={create.isPending}>
            {t("request.draftLetter")}
          </Button>
        </>
      }
    >
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <Segmented
          label={t("request.kindLabel")}
          value={kind}
          onChange={setKind}
          items={(["extension", "write_off", "reduction"] as const).map((k) => ({ key: k, label: t(`request.kind.${k}`) }))}
        />
        <MultiSelect
          label={t("request.declarations", { term: declaration })}
          required
          value={ids}
          onChange={setIds}
          options={realisations.items.map((r) => ({ value: r.id, label: r.declaration_ref ?? r.invoice_ref ?? r.id, hint: r.invoice_ref ?? undefined, description: r.deadline ? t("request.deadlineHint", { date: r.deadline }) : undefined }))}
          error={err("realisation_ids")}
        />
        {kind === "extension" ? (
          <DateInput label={t("request.newDeadline")} required value={date} onChange={setDate} error={err("requested_date")} />
        ) : (
          <MoneyInput label={kind === "write_off" ? t("request.writeOffAmount") : t("request.reductionAmount")} required currencyLocked value={{ amount, currency }} onChange={(m) => setAmount(m.amount)} error={err("amount")} />
        )}
        <Textarea label={t("request.reason")} required value={reason} onChange={setReason} maxLength={1000} error={err("reason")} placeholder={t("request.reasonPlaceholder")} />
        {error && <Callout tone="block">{error}</Callout>}
      </form>
    </Dialog>
  );
}

function DecideDialog({ request: r, to, onClose }: { request: RealisationRequest; to: RealisationRequestStatus; onClose: () => void }) {
  const t = useProceedsT();
  const errorText = useErrorText();
  const { today } = useWorkspaceDay();
  const update = useUpdateRealisationRequest();
  const [bankRef, setBankRef] = useState(r.bank_reference ?? "");
  const [date, setDate] = useState<string | null>(today);
  const [error, setError] = useState<string | null>(null);
  const decision = to === "approved" || to === "rejected";
  async function submit() {
    setError(null);
    try {
      await update.mutateAsync({ id: r.id, version: r.version, body: { status: to, ...(decision ? { bank_reference: bankRef.trim() || null, decided_on: date } : {}) } });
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
      title={t(`request.to.${to}`)}
      description={t(`request.toHint.${to}`)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant={to === "withdrawn" || to === "rejected" ? "dangerSolid" : "primary"} onClick={submit} loading={update.isPending}>
            {t(`request.to.${to}`)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {to === "sent" && r.approval_id && (
          <p className="m-0 text-[13px] text-ink-3">
            <Link href={subjectHref("approval", r.approval_id) ?? "/approvals"} className="hit-y text-action hover:underline">
              {t("request.openApproval")}
            </Link>
          </p>
        )}
        {decision && (
          <>
            <TextInput label={t("request.bankReference")} optional mono value={bankRef} onChange={setBankRef} />
            <DateInput label={t("request.decidedOn")} value={date} onChange={setDate} max={today} />
          </>
        )}
        {error && <Callout tone="block">{error}</Callout>}
      </div>
    </Dialog>
  );
}
