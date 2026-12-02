"use client";

// RLS-04 Record e-BRC (pack's proceeds certificate) — enter a certificate number, or upload the issuer's file and match it.
import { useBreadcrumb } from "@/components/shell/shell-context";
import { useMemo, useState } from "react";
import { DataTable, DateText, ListPage, NotStated, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { Button, Callout, DateInput, FileDrop, IconFile, IconUpload, Select, TextInput, formatBytes, useToast } from "@/components/ui";
import { useCertificates, useImportCertificates, useRealisations, useRecordRealisationStage, type Certificate, type CertificateImportResult, type CertificateMatch } from "@/lib/api/proceeds";
import { packTerm } from "@/lib/packs";
import { useErrorText } from "@/lib/i18n/errors";
import { moneyLabel, Dialog, Amount, ProceedsTabs, StatusPill, inValues, useHomePack, useMoneyAccess, useProceedsT, useSetParams, useUrlFlag, useWorkspaceDay, useFittedColumns } from "../shared";
import { NoScheme } from "./realisation-screen";

const MATCHES: CertificateMatch[] = ["matched", "unmatched", "ambiguous", "skipped"];
const tone = (m: CertificateMatch) => (m === "matched" ? "ok" : m === "ambiguous" ? "warn" : m === "unmatched" ? "block" : "neutral");

export function CertificatesScreen() {
  const t = useProceedsT();
  const pack = useHomePack();
  if (!pack.loading && !pack.pack?.realisation?.certificate) return <NoScheme screen="RLS-04" title={t("certificate.title")} />;
  return <Certificates />;
}

function Certificates() {
  const t = useProceedsT();
  useBreadcrumb(t("certificate.title"));
  const pack = useHomePack();
  const { canWrite } = useMoneyAccess();
  const [mode] = useUrlFlag("record");
  const [prefill] = useUrlFlag("number");
  const setParams = useSetParams();
  const name = pack.pack?.realisation?.certificate?.name ?? t("certificate.generic");
  const declaration = packTerm(pack.code, "exportDeclaration", pack.pack);

  const fields = useMemo<FilterField<Certificate>[]>(
    () => [
      { id: "match", label: t("certificate.matchLabel"), type: "enum", options: MATCHES.map((m) => ({ value: m, label: t(`certificate.match.${m}`) })), value: (r) => r.match_status },
      { id: "issued_on", label: t("certificate.issued"), type: "date", value: (r) => r.issued_on },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "attention", label: t("certificate.quick.attention"), clauses: [{ field: "match", op: "in", values: ["unmatched", "ambiguous"] }] },
      { id: "matched", label: t("certificate.match.matched"), clauses: [{ field: "match", op: "in", values: ["matched"] }] },
    ],
    [t],
  );
  const list = useListState<Certificate>({ page: "certificates", fields, quickFilters: quick, defaults: { sort: [{ id: "issued_on", desc: true }] } });
  const q = useCertificates({ match_status: inValues(list.clauses, "match") as CertificateMatch[] | undefined, q: list.q.trim() || undefined, limit: 100 });
  const rows = useMemo(() => list.apply(q.items, { search: (r) => [r.number, r.declaration_ref, r.bill_ref].join(" ") }), [list, q.items]);

  const columns = useMemo<TableColumn<Certificate>[]>(
    () => [
      { id: "number", header: t("certificate.number", { name }), kind: "ref", width: 190, hideable: false, value: (r) => r.number, cell: (r) => <span className="mono text-[12.5px] font-medium">{r.number}</span>, card: "title" },
      { id: "issued_on", header: t("certificate.issued"), kind: "date", value: (r) => r.issued_on, cell: (r) => <DateText value={r.issued_on} />, card: "subtitle" },
      { id: "declaration", width: 140, header: declaration, value: (r) => r.declaration_ref, cell: (r) => (r.declaration_ref ? <span className="mono text-[12.5px]">{r.declaration_ref}</span> : <NotStated />), card: "subtitle" },
      { id: "bill", width: 150, header: t("certificate.bill"), value: (r) => r.bill_ref, cell: (r) => (r.bill_ref ? <span className="mono text-[12.5px] text-ink-3">{r.bill_ref}</span> : <NotStated />), card: "hidden" },
      { id: "realised", width: 150, header: t("certificate.realised"), kind: "money", money: (r) => ({ amount: r.realised_amount, currency: r.currency }), card: "meta" },
      { id: "realised_on", header: t("certificate.realisedOn"), kind: "date", value: (r) => r.realised_on, cell: (r) => <DateText value={r.realised_on} />, hidden: true, card: "hidden" },
      {
        id: "match",
        header: t("certificate.matchLabel"),
        kind: "status",
        width: 220,
        value: (r) => r.match_status,
        cell: (r) => (
          <span className="flex min-w-0 flex-col gap-0.5">
            <StatusPill tone={tone(r.match_status)}>{t(`certificate.match.${r.match_status}`)}</StatusPill>
            {r.match_note_label && (
              <span className="block max-w-[15rem] truncate text-[11.5px] text-ink-4" title={r.match_note_label}>
                {r.match_note_label}
              </span>
            )}
          </span>
        ),
        card: "badge",
      },
      { id: "source", header: t("certificate.source"), value: (r) => r.source, cell: (r) => <span className="text-ink-3">{t(`certificate.sourceKind.${r.source}`)}</span>, hidden: true, card: "hidden" },
    ],
    [t, name, declaration],
  );
  const fitted = useFittedColumns(columns, ["source", "realised_on", "bill", "issued_on"]);

  return (
    <>
      <ListPage
        list={list}
        screen="RLS-04"
        title={t("certificate.titleNamed", { name })}
        noun={t("certificate.noun")}
        meta={<ProceedsTabs />}
        count={rows.length}
        archivable={false}
        primaryAction={canWrite ? { label: t("certificate.upload"), onClick: () => setParams({ record: "upload" }) } : null}
        moreActions={canWrite ? [{ id: "enter", label: t("certificate.enter"), onSelect: () => setParams({ record: "number" }) }] : []}
        sortOptions={[{ id: "issued_on", label: t("certificate.issued") }]}
        loading={q.query.isLoading || pack.loading}
        error={q.query.error}
        onRetry={() => q.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("certificate.emptyTitle", { name }), body: t("certificate.emptyBody") }}
      >
        <DataTable
          label={t("certificate.title")}
          list={list}
          rows={rows}
          columns={fitted}
          getRowId={(r) => r.id}
          sorting="client"
          // Unmatched and ambiguous certificates are left for a person: open "Enter number" with this one filled in.
          onRowOpen={canWrite ? (r) => (r.match_status !== "matched" ? setParams({ record: "number", number: r.number }) : undefined) : undefined}
          rowActions={(r) => (canWrite && r.match_status !== "matched" ? [{ id: "record", label: t("certificate.recordAgainst"), onSelect: () => setParams({ record: "number", number: r.number }) }] : [])}
          hasMore={q.hasMore} loadingMore={q.isLoadingMore} onLoadMore={q.loadMore} persistKey="money-certificates" />
      </ListPage>
      <ImportDialog open={mode === "upload"} name={name} onClose={() => setParams({ record: null })} />
      <EnterNumberDialog open={mode === "number"} name={name} initialNumber={prefill ?? ""} initialDate={q.items.find((c) => c.number === prefill)?.issued_on ?? null} onClose={() => setParams({ record: null, number: null })} />
    </>
  );
}

function ImportDialog({ open, name, onClose }: { open: boolean; name: string; onClose: () => void }) {
  const t = useProceedsT();
  const errorText = useErrorText();
  const upload = useImportCertificates();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CertificateImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFile(null);
      setResult(null);
      setError(null);
    }
  }
  async function submit() {
    if (!file) return;
    setError(null);
    try {
      setResult(await upload.mutateAsync({ file }));
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={t("certificate.uploadTitle", { name })}
      description={t("certificate.uploadDescription")}
      footer={
        result ? (
          <Button variant="primary" onClick={onClose}>
            {t("common.done")}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" icon={<IconUpload size={14} />} onClick={submit} disabled={!file} loading={upload.isPending}>
              {t("certificate.uploadConfirm")}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3" aria-live="polite">
          <Callout tone={result.unmatched ? "warn" : "ok"} title={t("certificate.result", { matched: result.matched, unmatched: result.unmatched, duplicates: result.duplicates })}>
            {t("certificate.resultRows", { rows: result.rows })}
          </Callout>
          {result.created.filter((c) => c.match_status !== "matched").length > 0 && (
            <div>
              <h3 className="eyebrow m-0 mb-1.5">{t("certificate.needsPerson")}</h3>
              <ul className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-card border border-line-soft p-0">
                {result.created
                  .filter((c) => c.match_status !== "matched")
                  .map((c) => (
                    <li key={c.id} className="flex flex-col gap-0.5 px-3 py-2 text-[13px]">
                      <span className="flex items-center justify-between gap-2">
                        <span className="mono font-medium">{c.number}</span>
                        <StatusPill tone={tone(c.match_status)}>{t(`certificate.match.${c.match_status}`)}</StatusPill>
                      </span>
                      {c.match_note_label && <span className="text-[12px] text-ink-4">{c.match_note_label}</span>}
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {result.issues.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px]">
              {result.issues.map((i) => (
                <li key={`${i.line_no}-${i.code}`} className="flex gap-2">
                  <span className="mono shrink-0 text-ink-4">{t("certificate.line", { n: i.line_no })}</span>
                  <span className="text-warn-ink">{i.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {error && <Callout tone="block">{error}</Callout>}
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-card border border-line-soft bg-subtle p-3 text-[13px]">
              <span className="flex min-w-0 items-center gap-2">
                <IconFile size={16} />
                <span className="truncate font-medium">{file.name}</span>
                <span className="text-ink-4">{formatBytes(file.size)}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => setFile(null)}>
                {t("certificate.change")}
              </Button>
            </div>
          ) : (
            <FileDrop accept=".csv,.txt,.xlsx,.xls,text/csv" maxSize={10 * 1024 * 1024} onFiles={(f) => setFile(f[0] ?? null)} title={t("certificate.drop")} hint={t("certificate.formats")} />
          )}
        </div>
      )}
    </Dialog>
  );
}

function EnterNumberDialog({ open, name, initialNumber, initialDate, onClose }: { open: boolean; name: string; initialNumber: string; initialDate: string | null; onClose: () => void }) {
  const t = useProceedsT();
  const errorText = useErrorText();
  const toast = useToast();
  const { today } = useWorkspaceDay();
  // The certificate completes a realisation: its last stage (names and codes come from each record).
  const open_ = useRealisations({ status: ["open"], limit: 200 }, { enabled: open });
  const lastOf = (x: (typeof open_.items)[number]) => x.stages[x.stages.length - 1];
  const ready = open_.items.filter((x) => x.stages.filter((s) => !s.done).length === 1 && !lastOf(x).done);
  const record = useRecordRealisationStage();
  const [rid, setRid] = useState("");
  const [number, setNumber] = useState(initialNumber);
  const [date, setDate] = useState<string | null>(initialDate ?? today);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState({ open, initialNumber, initialDate });
  if (seen.open !== open || seen.initialNumber !== initialNumber || seen.initialDate !== initialDate) {
    setSeen({ open, initialNumber, initialDate });
    if (open) {
      setNumber(initialNumber);
      setDate(initialDate ?? today);
      setError(null);
    }
  }
  const r = ready.find((x) => x.id === rid);
  const last = r ? lastOf(r) : ready[0] ? lastOf(ready[0]) : null;
  async function submit() {
    if (!r || !last || !number.trim()) return;
    setError(null);
    try {
      await record.mutateAsync({ id: r.id, version: r.version, body: { stage: last.code, reference: number.trim(), occurred_on: date } });
      toast(t("certificate.recorded", { name }), { tone: "ok" });
      setRid("");
      setNumber("");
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
      title={t("certificate.enterTitle", { name })}
      description={t("certificate.enterDescription")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={record.isPending} disabled={!r || !number.trim()}>
            {t("certificate.enterConfirm")}
          </Button>
        </>
      }
    >
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <Select
          label={t("certificate.forRealisation")}
          required
          value={rid}
          onChange={setRid}
          options={ready.map((x) => ({ value: x.id, label: `${x.invoice_ref ?? ""}${x.declaration_ref ? ` · ${x.declaration_ref}` : ""}`, hint: x.amount ? moneyLabel(x.amount, x.currency) : undefined }))}
          placeholder={ready.length ? t("certificate.choose") : t("certificate.noneReady")}
        />
        {r && (
          <p className="m-0 text-[12.5px] text-ink-4">
            {t("certificate.realised")} <Amount amount={r.amount} currency={r.currency} visible={r.amounts_visible} className="text-[12.5px]" />
          </p>
        )}
        <TextInput label={last?.reference_label ?? t("certificate.number", { name })} required mono value={number} onChange={setNumber} />
        <DateInput label={t("certificate.issued")} value={date} onChange={setDate} max={today} />
        {error && <Callout tone="block">{error}</Callout>}
      </form>
    </Dialog>
  );
}
