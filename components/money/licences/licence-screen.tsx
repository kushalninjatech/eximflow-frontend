"use client";

// LIC-02 Licence record — import entitlement vs used; export obligation vs fulfilled; obligation due; closure status.
import { useState } from "react";
import { RecordPage } from "@/components/patterns";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { Button, Callout, DateInput, MoneyInput, NumberInput, Segmented, Select, TextInput, Timeline, useToast } from "@/components/ui";
import { licenceLinkProblem, licenceProgress, useLicence, useLinkLicence, type Licence, type LicenceLink } from "@/lib/api/incentives";
import * as D from "@/lib/api/payments/decimal";
import { packTerm } from "@/lib/packs";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { formatDate } from "@/lib/format";
import { Dialog, Amount, Meter, StatusPill, useHomePack, useMoneyAccess, useMoneyT, useProceedsT, useWorkspaceDay } from "../shared";
import { licenceTone } from "./licences-screen";

export function LicenceScreen({ id }: { id: string }) {
  const t = useProceedsT();
  const q = useLicence(id);
  const l = q.data;
  const { canWrite } = useMoneyAccess();
  const { today } = useWorkspaceDay();
  const [linking, setLinking] = useState<"import" | "export" | null>(null);
  useBreadcrumb(l ? `${l.number} · ${l.scheme_label}` : null);
  const p = l ? licenceProgress(l, today) : null;
  const allowed = l ? D.sum(l.items.map((i) => i.allowed_value)) : "0";
  const used = l ? D.sum(l.items.map((i) => i.used_value)) : "0";
  const open = l && (l.status === "active" || l.status === "eo_fulfilled");

  return (
    <>
      <RecordPage
        screen="LIC-02"
        noun={t("licence.one")}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        back={{ label: t("licence.title"), href: "/licences" }}
        header={{
          ref: l?.number ?? "",
          title: l?.scheme_label ?? "",
          status: l ? <StatusPill tone={licenceTone(l.status)}>{t(`licence.status.${l.status}`)}</StatusPill> : null,
          facts:
            l && p
              ? [
                  { label: t("licence.importUsed"), value: `${p.importUsedPct}%` },
                  { label: t("licence.eoFulfilled"), value: `${p.eoFulfilledPct}%` },
                  { label: t("licence.eoRemaining"), value: <Amount amount={p.eoRemaining} currency={l.currency} visible={l.amounts_visible} /> },
                  {
                    label: t("licence.eoDue"),
                    value: (
                      <span className={cn(p.tone === "block" && "text-block-ink", p.tone === "warn" && "text-warn-ink")}>
                        {formatDate(l.eo_due_on, { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    ),
                  },
                ]
              : [],
          primary: l && canWrite && open ? { label: t("licence.linkExport"), onClick: () => setLinking("export") } : null,
          secondary: l && canWrite && open ? [{ label: t("licence.linkImport"), onClick: () => setLinking("import"), disabledReason: l.import_valid_until < today ? t("licence.importClosed") : null }] : [],
        }}
        tabs={
          l
            ? [
                { id: "entitlement", label: t("licence.entitlement"), count: l.items.length, content: <Entitlement l={l} allowed={allowed} used={used} /> },
                { id: "obligation", label: t("licence.obligation"), content: <Obligation l={l} /> },
                { id: "links", label: t("licence.links"), count: l.links.length, content: <Links l={l} /> },
              ]
            : []
        }
        rail={
          l
            ? {
                deadlines: [
                  { id: "import", label: t("licence.importValidity"), at: `${l.import_valid_until}T23:59:00Z`, done: l.import_valid_until < today },
                  { id: "eo", label: t("licence.eoDue"), at: `${l.eo_due_on}T23:59:00Z`, done: l.status !== "active" },
                ],
              }
            : undefined
        }
      />
      {l && linking && <LinkDialog licence={l} kind={linking} onClose={() => setLinking(null)} />}
    </>
  );
}

function Entitlement({ l, allowed, used }: { l: Licence; allowed: string; used: string }) {
  const t = useProceedsT();
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[13px] text-ink-3">
        {t("licence.entitlementSummary")} <Amount amount={used} currency={l.currency} visible={l.amounts_visible} className="text-[13px] font-medium" /> {t("licence.of")}{" "}
        <Amount amount={allowed} currency={l.currency} visible={l.amounts_visible} className="text-[13px] font-medium" />
      </p>
      <ul className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-card border border-line-soft bg-panel p-0">
        {l.items.map((i) => {
          const pct = D.isPositive(i.allowed_value) ? Number(D.share(i.used_value, i.allowed_value, 1)) : 0;
          return (
            <li key={i.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)] sm:items-center sm:gap-6">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-[13.5px] font-medium">{i.description}</span>
                <span className="text-[12px] text-ink-4">
                  {i.hs_code && <span className="mono">{i.hs_code}</span>}
                  {i.allowed_quantity && ` · ${t("licence.qtyUsed", { used: i.used_quantity, allowed: i.allowed_quantity, unit: i.unit })}`}
                </span>
              </span>
              <span className="flex flex-col gap-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12.5px]">
                  <Amount amount={i.used_value} currency={l.currency} visible={l.amounts_visible} className="text-[12.5px]" />
                  <span className="whitespace-nowrap text-ink-4">
                    {t("licence.of")} <Amount amount={i.allowed_value} currency={l.currency} visible={l.amounts_visible} className="text-[12.5px]" />
                  </span>
                </span>
                <Meter pct={pct} label={i.description} tone={pct >= 100 ? "warn" : "info"} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Obligation({ l }: { l: Licence }) {
  const t = useProceedsT();
  const pct = D.isPositive(l.eo_required_value) ? Number(D.share(l.eo_fulfilled_value, l.eo_required_value, 1)) : 0;
  const exports = l.links.filter((x) => x.kind === "export");
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-card border border-line-soft bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-ink-4">{t("licence.eoFulfilled")}</div>
            <Amount amount={l.eo_fulfilled_value} currency={l.currency} size="lg" visible={l.amounts_visible} />
          </div>
          <div className="text-end text-[12.5px] text-ink-4">
            {t("licence.eoRequired")} <Amount amount={l.eo_required_value} currency={l.currency} visible={l.amounts_visible} className="text-[12.5px]" />
          </div>
        </div>
        <Meter className="mt-3" pct={pct} label={t("licence.eoFulfilled")} tone={pct >= 100 ? "ok" : "info"} />
        {l.scheme === "epcg" && (
          <p className="m-0 mt-3 text-[12.5px] text-ink-4">
            {t("licence.epcgNote")} <Amount amount={l.duty_saved} currency={l.currency} visible={l.amounts_visible} className="text-[12.5px]" />
          </p>
        )}
        {l.eodc_ref && <p className="m-0 mt-2 text-[12.5px] text-ink-3">{t("licence.eodcRef", { ref: l.eodc_ref })}</p>}
      </div>
      {exports.length === 0 ? <p className="m-0 text-[13px] text-ink-4">{t("licence.noExports")}</p> : <LinkList l={l} links={exports} />}
    </div>
  );
}

function Links({ l }: { l: Licence }) {
  const t = useProceedsT();
  if (!l.links.length) return <p className="m-0 py-8 text-center text-[13px] text-ink-4">{t("licence.noLinks")}</p>;
  return (
    <Timeline
      events={[...l.links]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((x) => ({
          id: x.id,
          at: x.created_at,
          title: t(x.kind === "export" ? "licence.linkedExport" : "licence.linkedImport", { ref: x.document_ref, line: x.line_no }),
          body: `${formatDate(x.document_date)} · ${x.value} ${l.currency}`,
          tone: x.kind === "export" ? "ok" : "info",
        }))}
    />
  );
}

function LinkList({ l, links }: { l: Licence; links: LicenceLink[] }) {
  const t = useProceedsT();
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-card border border-line-soft bg-panel p-0">
      {links.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
          <span className="flex flex-col">
            <span className="mono font-medium">{x.document_ref}</span>
            <span className="text-[12px] text-ink-4">{t("licence.lineOn", { line: x.line_no, date: formatDate(x.document_date) })}</span>
          </span>
          <Amount amount={x.value} currency={l.currency} visible={l.amounts_visible} />
        </li>
      ))}
    </ul>
  );
}

/** LIC-03 Link an export declaration line (fulfils the obligation) or an import declaration line (uses entitlement). */
function LinkDialog({ licence: l, kind: initial, onClose }: { licence: Licence; kind: "import" | "export"; onClose: () => void }) {
  const t = useProceedsT();
  const tm = useMoneyT();
  const errorText = useErrorText();
  const toast = useToast();
  const pack = useHomePack();
  const { today } = useWorkspaceDay();
  const link = useLinkLicence();
  const [kind, setKind] = useState(initial);
  const [ref, setRef] = useState("");
  const [date, setDate] = useState<string | null>(today);
  const [line, setLine] = useState("1");
  const [item, setItem] = useState(l.items[0]?.id ?? "");
  const [qty, setQty] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const doc = packTerm(pack.code, kind === "export" ? "exportDeclaration" : "importDeclaration", pack.pack);
  const body = { kind, document_ref: ref.trim(), document_date: date ?? "", line_no: Number(line) || 1, item_id: kind === "import" ? item : null, quantity: kind === "import" && qty ? qty : null, value };
  const ready = !!ref.trim() && !!date && !!value;
  const p = ready ? licenceLinkProblem(l, body) : null;
  async function submit() {
    if (!ready || p) return;
    setError(null);
    try {
      await link.mutateAsync({ id: l.id, version: l.version, body });
      toast(t("licence.linked"), { tone: "ok" });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={t("licence.link")}
      description={t("licence.linkDescription", { number: l.number })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={link.isPending} disabled={!ready || !!p}>
            {t("licence.linkConfirm")}
          </Button>
        </>
      }
    >
      <form noValidate className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <Segmented
          label={t("licence.linkKind")}
          value={kind}
          onChange={setKind}
          items={[
            { key: "export", label: t("licence.exportLine", { term: packTerm(pack.code, "exportDeclaration", pack.pack) }) },
            { key: "import", label: t("licence.importLine", { term: packTerm(pack.code, "importDeclaration", pack.pack) }) },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_6rem]">
          <TextInput label={t("licence.documentRef", { term: doc })} required mono value={ref} onChange={setRef} />
          <DateInput label={t("licence.documentDate")} required value={date} onChange={setDate} />
          <NumberInput label={t("licence.lineNo")} required value={line} onChange={setLine} min="1" scale={0} />
        </div>
        {kind === "import" && (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
            <Select label={t("licence.item")} required value={item} onChange={setItem} options={l.items.map((i) => ({ value: i.id, label: i.description, hint: i.hs_code ?? undefined }))} />
            <NumberInput label={t("licence.quantity")} optional value={qty} onChange={setQty} scale={3} suffix={l.items.find((i) => i.id === item)?.unit} />
          </div>
        )}
        <MoneyInput label={t("licence.value")} required currencyLocked value={{ amount: value, currency: l.currency }} onChange={(m) => setValue(m.amount)} />
        {p && <Callout tone="block">{tm(`rules.${p.key}`, p.params ?? {})}</Callout>}
        {error && <Callout tone="block">{error}</Callout>}
      </form>
    </Dialog>
  );
}
