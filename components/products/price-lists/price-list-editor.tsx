"use client";

// PRL-02 Price list editor (opens PRL-03 Bulk price change and PRL-04 Clone price list)
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { FieldList, HistoryDrawer, HistoryList, InlineField, NotStated, RecordPage, StatusText, useRecordWrite } from "@/components/patterns";
import { Flag, IconCopy, IconHistory, IconSpreadsheet, NumberInput, PartyPicker, RefChip, Select, DateInput, Tag, useToast, unitLabel } from "@/components/ui";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { versionOf } from "@/lib/api/core/etag";
import { formatDate, formatDecimal } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { checkHeader, listScope, priceListGuards, priceListsApi, type IncotermCode, type PriceListDetail, type PriceListUpdate } from "@/lib/api/price-lists";
import { useArchivePriceList, usePriceList, usePriceLookup, useRestorePriceList, useUpdatePriceList } from "@/lib/api/price-lists/hooks";
import { BuyerChips, CountriesField, ValidityText } from "./price-lists-screen";
import { LinesGrid } from "./lines-grid";
import { BulkPriceDialog } from "./bulk-dialog";
import { CloneDialog } from "./clone-dialog";
import { Section, useApiErrorText, useIssueText, useLooseT, usePermSet, useToday } from "../shared";
import type { Tone } from "@/lib/api/core/types";

const STATUS_TONE: Record<string, Tone> = { draft: "neutral", active: "ok", inactive: "neutral" };
const INCOTERMS = ["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"];

export function PriceListEditorScreen({ id }: { id: string }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const toast = useToast();
  const today = useToday();
  const router = useRouter();
  const params = useSearchParams();
  const issueText = useIssueText("products");
  const errorText = useApiErrorText("products");
  const { perms } = usePermSet();
  const pl = usePriceList(id);
  const d = pl.data;
  const update = useUpdatePriceList(id);
  const archive = useArchivePriceList(id);
  const restore = useRestorePriceList(id);
  const [bulk, setBulk] = useState(false);
  const [clone, setClone] = useState(params.get("clone") === "1");
  const [history, setHistory] = useState(false);
  const [dirty, setDirty] = useState(false);
  const onDirty = useCallback((v: boolean) => setDirty(v), []);
  useBreadcrumb(d ? `${d.ref} · ${d.name}` : null);

  const write = useRecordWrite<PriceListDetail>({
    record: d,
    noun: t("pl.nounOne"),
    fields: [
      { key: "name", label: t("pl.name") },
      { key: "currency", label: t("pl.currency") },
      { key: "incoterm", label: t("pl.incoterm") },
      { key: "incoterm_place", label: t("pl.place") },
      { key: "valid_from", label: t("pl.validFrom") },
      { key: "valid_to", label: t("pl.validTo") },
      { key: "notes", label: t("pl.notes") },
    ],
    save: (patch, ifMatch) => priceListsApi().update(id, patch as PriceListUpdate, versionOf(ifMatch) ?? d?.version ?? 0),
    reload: () => priceListsApi().get(id),
    onSaved: () => void pl.refetch(),
  });

  if (!d) {
    return <RecordPage screen="PRL-02" noun={t("pl.nounOne")} loading={pl.isLoading} error={pl.error} onRetry={() => void pl.refetch()} back={{ label: t("pl.title"), href: "/price-lists" }} header={{ ref: "", title: "" }} tabs={[]} />;
  }

  const g = priceListGuards(d, perms);
  const readOnly = !g.canEdit;
  const saveHeader = async (patch: PriceListUpdate) => {
    const merged = { name: d.name, valid_from: d.valid_from, valid_to: d.valid_to, incoterm: d.incoterm, incoterm_place: d.incoterm_place, ...patch };
    const issues = checkHeader(merged);
    if (issues.length) throw new Error(issueText(issues[0]));
    return write.save(patch as Partial<PriceListDetail>);
  };
  const setStatus = async (status: "active" | "inactive") => {
    try {
      await update.mutateAsync({ body: { status }, version: d.version });
      toast(status === "active" ? t("pl.activated", { ref: d.ref }) : t("pl.deactivated", { ref: d.ref }), { tone: "ok" });
    } catch (err) {
      toast(errorText(err), { tone: "block" });
    }
  };

  const primary =
    d.status === "active"
      ? g.canDeactivate
        ? { label: t("pl.deactivate"), onClick: () => void setStatus("inactive") }
        : null
      : !readOnly
        ? { label: t("pl.activate"), onClick: () => void setStatus("active"), disabledReason: g.activateBlocked ? t("guards.activateEmpty") : dirty ? t("pl.saveFirst") : null }
        : null;

  return (
    <>
      <RecordPage
        screen="PRL-02"
        noun={t("pl.nounOne")}
        back={{ label: t("pl.title"), href: "/price-lists" }}
        header={{
          ref: d.ref,
          title: d.name,
          status: (
            <span className="inline-flex flex-wrap items-center gap-2">
              <StatusText tone={STATUS_TONE[d.status]}>{lt(`status.${d.status}`)}</StatusText>
              <Tag>{lt(`scope.${listScope(d)}`)}</Tag>
            </span>
          ),
          facts: [
            { label: t("pl.currency"), value: <span className="mono">{d.currency}</span> },
            { label: t("pl.basis"), value: d.incoterm ? [d.incoterm, d.incoterm_place].filter(Boolean).join(" ") : <NotStated /> },
            { label: t("pl.validity"), value: <ValidityText pl={d} today={today} /> },
            { label: t("pl.lines"), value: <span className="mono tabular">{d.line_count}</span> },
          ],
          primary,
          secondary: [
            { label: t("pl.bulk"), icon: <IconSpreadsheet size={14} />, onClick: () => setBulk(true), hidden: readOnly, disabledReason: d.line_count === 0 ? t("pl.bulkEmpty") : dirty ? t("pl.saveFirst") : null },
            { label: t("pl.clone"), icon: <IconCopy size={14} />, onClick: () => setClone(true), hidden: !g.canClone },
            { label: t("record.history"), icon: <IconHistory size={14} />, onClick: () => setHistory(true) },
          ],
        }}
        archive={
          g.canArchive
            ? {
                noun: t("pl.nounOne"),
                reasons: [t("pl.reasonReplaced"), t("pl.reasonExpired"), t("record.reasonMistake")],
                onConfirm: () => archive.mutateAsync({ version: d.version }),
              }
            : undefined
        }
        archived={d.archived_at ? { at: d.archived_at, canRestore: g.canRestore, onRestore: () => restore.mutateAsync() } : null}
        tabs={[
          {
            id: "lines",
            label: t("pl.tabLines"),
            count: d.line_count,
            content: (
              <div className="flex flex-col gap-5">
                <LinesGrid detail={d} readOnly={readOnly} onDirtyChange={onDirty} />
                <LookupPanel detail={d} />
              </div>
            ),
          },
          {
            id: "terms",
            label: t("pl.tabTerms"),
            content: (
              <div className="grid gap-5 wide:grid-cols-2">
                <Section title={t("pl.terms")} id="pl-terms">
                  <div className="px-4 py-1 md:px-5">
                    <FieldList>
                      <InlineField label={t("pl.name")} value={d.name} display={d.name} field={{ type: "text", required: true, maxLength: 200 }} readOnly={readOnly} onSave={(v) => saveHeader({ name: v })} />
                      <InlineField
                        label={t("pl.currency")}
                        value={d.currency}
                        display={<span className="mono">{d.currency}</span>}
                        field={{ type: "text", required: true, pattern: { regex: "^[A-Za-z]{3}$", message: t("pl.currencyInvalid") }, help: g.canChangeCurrency ? undefined : t("pl.currencyLocked") }}
                        readOnly={readOnly || !g.canChangeCurrency}
                        onSave={(v) => saveHeader({ currency: v.toUpperCase() })}
                      />
                      <InlineField label={t("pl.incoterm")} value={d.incoterm ?? ""} display={d.incoterm ?? <NotStated />} field={{ type: "select", options: [{ value: "", label: t("pl.noIncoterm") }, ...INCOTERMS.map((x) => ({ value: x, label: x }))] }} readOnly={readOnly} onSave={(v) => saveHeader({ incoterm: (v || null) as IncotermCode | null, ...(v ? {} : { incoterm_place: null }) })} />
                      <InlineField label={t("pl.place")} value={d.incoterm_place ?? ""} display={d.incoterm_place ?? <NotStated />} field={{ type: "text", maxLength: 120 }} readOnly={readOnly} onSave={(v) => saveHeader({ incoterm_place: v || null })} />
                      <InlineField label={t("pl.validFrom")} value={d.valid_from ?? ""} display={d.valid_from ? formatDate(d.valid_from, { day: "numeric", month: "short", year: "numeric" }) : <NotStated />} field={{ type: "date" }} readOnly={readOnly} onSave={(v) => saveHeader({ valid_from: v || null })} />
                      <InlineField label={t("pl.validTo")} value={d.valid_to ?? ""} display={d.valid_to ? formatDate(d.valid_to, { day: "numeric", month: "short", year: "numeric" }) : <NotStated />} field={{ type: "date" }} readOnly={readOnly} onSave={(v) => saveHeader({ valid_to: v || null })} />
                      <InlineField label={t("pl.notes")} value={d.notes ?? ""} display={d.notes || <NotStated />} field={{ type: "textarea", maxLength: 1000 }} readOnly={readOnly} onSave={(v) => saveHeader({ notes: v || null })} />
                    </FieldList>
                  </div>
                </Section>
                <Section title={t("pl.appliesTo")} description={t("pl.appliesHint")} id="pl-applies">
                  <AppliesTo detail={d} readOnly={readOnly} save={saveHeader} />
                </Section>
              </div>
            ),
          },
          { id: "history", label: t("tabs.history"), content: <HistoryList subject={{ type: "price_list", id }} /> },
        ]}
      />
      {write.dialog}
      <HistoryDrawer open={history} onClose={() => setHistory(false)} subject={{ type: "price_list", id }} title={t("pl.historyOf", { ref: d.ref })} />
      {bulk && <BulkPriceDialog detail={d} onClose={() => setBulk(false)} />}
      {clone && (
        <CloneDialog
          detail={d}
          onClose={() => {
            setClone(false);
            if (params.get("clone")) router.replace(`/price-lists/${id}`);
          }}
          onDone={(newId) => router.push(`/price-lists/${newId}`)}
        />
      )}
    </>
  );
}

function AppliesTo({ detail: d, readOnly, save }: { detail: PriceListDetail; readOnly: boolean; save: (p: PriceListUpdate) => Promise<unknown> }) {
  const t = useT("products");
  const toast = useToast();
  const [pick, setPick] = useState("");
  const names = useMemo(() => Object.fromEntries(d.buyers.map((b) => [b.id, b.name])), [d.buyers]);
  const run = (p: PriceListUpdate) => save(p).catch((e: Error) => toast(e.message, { tone: "block" }));
  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-5">
      <div className="flex flex-col gap-2">
        {!readOnly && (
          <PartyPicker
            label={t("pl.buyers")}
            role="customer"
            value={pick}
            onChange={(v) => {
              setPick("");
              if (v && !d.buyers.some((b) => b.id === v)) void run({ buyer_ids: [...d.buyers.map((b) => b.id), v] });
            }}
            hint={t("pl.buyersHint")}
          />
        )}
        {d.buyers.length ? (
          readOnly ? (
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {d.buyers.map((b) => (
                <li key={b.id} className="inline-flex items-center gap-1.5 rounded-chip border border-hairline bg-subtle px-2 py-0.5 text-[12.5px] text-ink-2">
                  {b.country && <Flag country={b.country} size={12} />}
                  {b.name}
                </li>
              ))}
            </ul>
          ) : (
            <BuyerChips ids={d.buyers.map((b) => b.id)} names={names} onRemove={(rm) => void run({ buyer_ids: d.buyers.filter((b) => b.id !== rm).map((b) => b.id) })} />
          )
        ) : (
          <p className="m-0 text-[12.5px] text-ink-4">{t("pl.noBuyers")}</p>
        )}
      </div>
      <CountriesField value={d.countries} onChange={(v) => void run({ countries: v })} disabled={readOnly} />
    </div>
  );
}

/** "What does a buyer pay?" — the ranked lookup across every list (GET /price-lists/lookup). */
function LookupPanel({ detail: d }: { detail: PriceListDetail }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const today = useToday();
  const productOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const l of d.lines) if (!seen.has(l.product_id)) seen.set(l.product_id, `${l.sku} · ${l.product_name}`);
    return [...seen].map(([value, label]) => ({ value, label }));
  }, [d.lines]);
  const [product, setProduct] = useState(productOptions[0]?.value ?? "");
  const [buyer, setBuyer] = useState(d.buyers[0]?.id ?? "");
  const [qty, setQty] = useState("");
  const [date, setDate] = useState(today);
  const line = d.lines.find((l) => l.product_id === product);
  const lookup = usePriceLookup(product ? { product, buyer: buyer || undefined, qty: qty || undefined, unit: line?.unit, date: date || undefined } : null);
  const r = lookup.data;
  if (!productOptions.length) return null;
  return (
    <Section id="pl-lookup" title={t("lookup.title")} description={t("lookup.subtitle")}>
      <div className="grid gap-4 px-4 py-4 md:px-5 wide:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="grid gap-3 sm:grid-cols-2 wide:grid-cols-1">
          <Select label={t("lookup.product")} value={product} onChange={setProduct} options={productOptions} />
          <PartyPicker label={t("lookup.buyer")} role="customer" value={buyer} onChange={setBuyer} allowCreate={false} />
          <NumberInput label={t("lookup.quantity", { unit: line?.unit ? unitLabel(line.unit) : "" })} value={qty} onChange={setQty} scale={6} min="0" suffix={<span className="text-[12px] text-ink-4">{line?.unit ? unitLabel(line.unit) : ""}</span>} />
          <DateInput label={t("lookup.date")} value={date} onChange={(v) => setDate(v ?? today)} />
        </div>
        <div aria-live="polite" className="min-w-0">
          {lookup.isLoading ? (
            <div className="skeleton h-28 rounded-card" />
          ) : !r ? null : (
            <div className="flex flex-col gap-3">
              <div className={`rounded-card border px-4 py-3 ${r.match ? "border-ok-line bg-ok-tint" : "border-hairline bg-subtle"}`}>
                {r.match ? (
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="mono tabular text-[22px] font-semibold text-ink">
                      {formatDecimal(r.match.unit_price, Math.min(4, Math.max(2, (r.match.unit_price.split(".")[1] ?? "").replace(/0+$/, "").length)))} <span className="text-[13px] font-normal text-ink-3">{r.match.currency}/{unitLabel(r.match.unit)}</span>
                    </span>
                    <span className="flex items-center gap-2 text-[12.5px] text-ink-3">
                      <RefChip value={r.match.price_list_ref} href={`/price-lists/${r.match.price_list_id}`} size="sm" />
                      {lt(`scope.${r.match.scope}`)}
                      {r.match.break_min_quantity && <Tag>{t("lookup.break", { qty: r.match.break_min_quantity })}</Tag>}
                    </span>
                  </div>
                ) : (
                  <p className="m-0 text-[14px] font-medium text-ink-2">{t("lookup.noMatch")}</p>
                )}
                <p className="m-0 mt-1 text-[12.5px] text-ink-3">{r.explanation}</p>
              </div>
              {r.candidates.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label={t("lookup.candidates")}>
                  {r.candidates.map((c) => (
                    <li key={c.line_id} className="flex flex-wrap items-center justify-between gap-2 rounded-control px-2 py-1.5 text-[12.5px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="mono text-ink-3">{c.price_list_ref}</span>
                        <span className="truncate text-ink-2">{c.price_list_name}</span>
                      </span>
                      <span className="flex items-center gap-3">
                        {c.unit_price && (
                          <span className="mono tabular text-ink-2">
                            {formatDecimal(c.unit_price)} {unitLabel(c.unit)}
                          </span>
                        )}
                        <StatusText tone={c.outcome === "matched" ? "ok" : c.outcome === "outranked" ? "info" : "neutral"}>{lt.has(`candidate.${c.outcome}`) ? lt(`candidate.${c.outcome}`) : c.outcome_label}</StatusText>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
