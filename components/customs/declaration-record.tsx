"use client";

// CUS-04 / CUS-06 / CUS-07 Declaration record: the declaration as filed (header, pack fields, lines), what customs
// did (events), warnings to check against the filed copy, and its history. Edits open the pack-driven editor.
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { usePermission } from "@/lib/permissions";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { Banner, Callout, KeyValueList, Tag, Timeline } from "@/components/ui";
import { countryName } from "@/components/ui/display";
import { IconEdit, IconFlag } from "@/components/ui/icons";
import { CommentsPanel, DateText, FilesPanel, HistoryList, MoneyText, NotStated, RecordPage, StatusText } from "@/components/patterns";
import { availableEvents, cancelRefusal, progress, useCancelDeclaration, useCustomsDeclaration, useDeclarationType, type Declaration, type DeclarationType } from "@/lib/api/customs";
import { useShipmentInfo } from "@/lib/api/customs/lookup";
import { DeclarationEditor } from "./declaration-editor";
import { DeclarationEventDialog, DeclarationProgress } from "./event-dialog";
import { Panel, filled } from "./shared";

const FACT_KEYS = { rodtep_claimed: 1, drawback_claimed: 1, licence_claimed: 1, leo_granted: 1, egm_filed: 1, igst_status: 1, ooc_granted: 1 } as const;
type FactKey = keyof typeof FACT_KEYS;
const IGST_VALUES = new Set(["lut", "bond", "igst_paid", "not_applicable"]);
type IgstValue = "lut" | "bond" | "igst_paid" | "not_applicable";

export function DeclarationRecord({ id }: { id: string }) {
  const t = useT("customs");
  const router = useRouter();
  const params = useSearchParams();
  const canWrite = usePermission("trade:write");
  const q = useCustomsDeclaration(id);
  const d = q.data;
  const type = useDeclarationType(d?.country, d?.type_code);
  const shipment = useShipmentInfo(d?.shipment_id);
  const cancel = useCancelDeclaration(id);
  const [editing, setEditing] = useState(false);
  const [eventOpen, setEventOpen] = useState(params.get("event") === "1");
  useBreadcrumb(d ? `${d.number ?? t("status.draft")} · ${d.type_name}` : null);

  const p = d ? progress(d) : null;
  const events = d && type.data ? availableEvents(d, type.data.events) : [];
  const nextEvent = events.find((e) => e.effect !== "amended") ?? null;
  const cancelled = d?.status === "cancelled";
  const refusal = d ? cancelRefusal(d) : null;

  const primary = !d || !canWrite || cancelled
    ? null
    : d.status === "draft"
      ? { label: t("record.completeFiling"), onClick: () => setEditing(true), icon: <IconEdit size={14} /> }
      : nextEvent
        ? { label: t("record.recordEvent", { name: nextEvent.name }), onClick: () => setEventOpen(true), icon: <IconFlag size={14} /> }
        : null;

  return (
    <>
      <RecordPage
        screen={d?.trade_direction === "import" ? "CUS-07" : d?.country === "IN" ? "CUS-04" : "CUS-06"}
        noun={d?.type_name ?? t("form.declaration")}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => void q.refetch()}
        back={{ label: t("register.title"), href: "/customs" }}
        header={
          d && p
            ? {
                ref: d.number ?? t("register.noNumber"),
                title: d.type_name,
                party: shipment.data?.counterparty ? { name: shipment.data.counterparty, country: d.trade_direction === "export" ? shipment.data.destinationCountry : shipment.data.originCountry, role: t(d.trade_direction === "export" ? "record.buyer" : "record.seller") } : null,
                status: <StatusText tone={p.tone}>{t(`step.${p.step}`)}</StatusText>,
                facts: [
                  { label: type.data?.value_basis_label ?? t("register.columns.value"), value: d.value && d.currency ? <MoneyText value={{ amount: d.value, currency: d.currency }} /> : <NotStated /> },
                  { label: t("form.baseValue", { currency: d.base_currency }), value: d.base_value ? <MoneyText value={{ amount: d.base_value, currency: d.base_currency }} muted /> : <NotStated /> },
                  { label: t("register.columns.date"), value: <DateText value={d.declaration_date} /> },
                  { label: type.data?.office_label ?? t("register.columns.office"), value: d.customs_office ? <span className="mono">{d.customs_office}</span> : <NotStated /> },
                  { label: t("register.columns.shipment"), value: d.shipment_ref ?? <NotStated /> },
                ],
                primary,
                secondary: [
                  { label: t("record.edit"), icon: <IconEdit size={14} />, hidden: !canWrite || cancelled || d.status === "draft", onClick: () => setEditing(true) },
                  { label: t("events.title"), hidden: !canWrite || cancelled || !events.length || !!(primary && nextEvent), onClick: () => setEventOpen(true) },
                  { label: t("register.openJob"), href: `/customs/jobs/${d.shipment_id}` },
                ],
              }
            : { ref: "", title: "" }
        }
        archive={
          d && canWrite
            ? {
                hidden: !!refusal,
                mode: "cancel",
                noun: d.type_name,
                reasonRequired: true,
                reasons: [t("cancel.reasons.refiled"), t("cancel.reasons.shipmentCancelled"), t("cancel.reasons.wrongShipment")],
                onConfirm: (reason) => cancel.mutateAsync({ reason, version: d.version }),
              }
            : undefined
        }
        banners={
          cancelled && d ? (
            <Banner tone="info">{t("record.cancelled", { reason: d.cancel_reason ?? "" })}</Banner>
          ) : d && !canWrite ? (
            <Banner tone="info">{t("record.readOnly")}</Banner>
          ) : undefined
        }
        tabs={
          d
            ? [
                { id: "overview", label: t("record.tabs.overview"), content: <Overview d={d} type={type.data} /> },
                { id: "lines", label: t("record.tabs.lines"), count: d.lines?.length ?? 0, content: <Lines d={d} type={type.data} /> },
                { id: "events", label: t("record.tabs.events"), count: d.events?.length ?? 0, content: <Events d={d} /> },
                { id: "files", label: t("record.tabs.files"), content: <FilesPanel subject={{ type: "customs_declaration", id }} readOnly={!canWrite || cancelled} /> },
                { id: "history", label: t("record.tabs.history"), content: <HistoryList subject={{ type: "customs_declaration", id }} /> },
              ]
            : []
        }
        rail={
          d
            ? {
                deadlines: [],
                related: [
                  ...(d.shipment_ref ? [{ id: "shipment", ref: d.shipment_ref, label: t("register.columns.shipment"), type: "shipment", href: `/shipments/${d.shipment_ref}` }] : []),
                  { id: "job", ref: t("record.brokerJob"), label: t("job.title"), type: "customs_job", href: `/customs/jobs/${d.shipment_id}` },
                ],
                comments: <CommentsPanel subject={{ type: "customs_declaration", id }} compact readOnly={!canWrite} />,
              }
            : undefined
        }
      />
      {d && editing && <DeclarationEditor open declaration={d} onClose={() => setEditing(false)} />}
      {d && (
        <DeclarationEventDialog
          open={eventOpen}
          onClose={() => {
            setEventOpen(false);
            if (params.get("event")) router.replace(`/customs/${id}`);
          }}
          declaration={d}
        />
      )}
    </>
  );
}

function Overview({ d, type }: { d: Declaration; type: DeclarationType | null | undefined }) {
  const t = useT("customs");
  const fieldLabel = (key: string) => type?.fields.find((f) => f.key === key)?.label ?? key;
  const choiceLabel = (key: string, value: unknown) => type?.fields.find((f) => f.key === key)?.choices.find((c) => c.value === value)?.label;
  const facts = Object.entries(d.facts ?? {}).filter(([, v]) => v !== null && v !== undefined);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        {(d.warnings?.length ?? 0) > 0 && (
          <Callout tone="warn" title={t("form.warnings", { count: d.warnings!.length })}>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {d.warnings!.map((w) => (
                <li key={`${w.field}-${w.code}`}>{w.message}</li>
              ))}
            </ul>
          </Callout>
        )}
        <Panel title={t("form.sections.identity")} actions={<DeclarationProgress declaration={d} />}>
          <KeyValueList
            items={filled([
              { key: "type", label: t("register.columns.type"), value: d.type_name },
              { key: "country", label: t("register.columns.country"), value: countryName(d.country) },
              { key: "number", label: type?.number_label ?? t("register.columns.number"), value: d.number, mono: !!d.number },
              { key: "date", label: t("register.columns.date"), value: d.declaration_date ? <DateText value={d.declaration_date} /> : null },
              { key: "office", label: type?.office_label ?? t("register.columns.office"), value: d.customs_office, mono: !!d.customs_office },
              { key: "direction", label: t("record.direction"), value: t(`direction.${d.trade_direction}`) },
              { key: "cleared", label: t("register.columns.cleared"), value: d.cleared_on ? <DateText value={d.cleared_on} /> : null },
              ...(d.trade_direction === "export"
                ? [
                    {
                      key: "exited",
                      label: t("register.columns.exited"),
                      value: d.exited_on ? (
                        <span>
                          {d.exit_ref && <span className="mono">{d.exit_ref} · </span>}
                          <DateText value={d.exited_on} />
                        </span>
                      ) : null,
                    },
                  ]
                : []),
            ])}
          />
        </Panel>
        <Panel title={t("form.sections.values")}>
          <KeyValueList
            items={filled([
              { key: "basis", label: t("record.valueBasis"), value: type?.value_basis_label ?? d.value_basis },
              { key: "value", label: t("register.columns.value"), value: d.value && d.currency ? <MoneyText value={{ amount: d.value, currency: d.currency }} /> : null },
              { key: "rate", label: t("form.rate"), value: d.exchange_rate, mono: !!d.exchange_rate },
              { key: "base", label: t("form.baseValue", { currency: d.base_currency }), value: d.base_value ? <MoneyText value={{ amount: d.base_value, currency: d.base_currency }} /> : null },
            ])}
          />
        </Panel>
      </div>
      <div className="flex flex-col gap-5">
        {type && type.fields.length > 0 && (
          <Panel title={t("form.sections.pack", { country: countryName(d.country) })}>
            <KeyValueList
              items={filled(type.fields.map((f) => {
                const v = d.data[f.key];
                const shown = v === true ? t("form.yes") : v === false ? t("form.no") : v === null || v === undefined ? null : (choiceLabel(f.key, v) ?? String(v));
                return { key: f.key, label: fieldLabel(f.key), value: shown, mono: f.kind === "text" };
              }))}
            />
          </Panel>
        )}
        {facts.length > 0 && (
          <Panel title={t("record.facts")} description={t("record.factsHint")}>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {facts.map(([k, v]) => (
                <li key={k}>
                  <Tag>
                    {k in FACT_KEYS ? t(`facts.${k as FactKey}`) : k.replace(/_/g, " ")}: {v === true ? t("form.yes") : v === false ? t("form.no") : k === "igst_status" && IGST_VALUES.has(String(v)) ? t(`flags.igstValue.${v as IgstValue}`) : String(v)}
                  </Tag>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {d.notes && (
          <Panel title={t("form.notes")}>
            <p className="m-0 whitespace-pre-wrap text-[13.5px] text-ink-2">{d.notes}</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

function Lines({ d, type }: { d: Declaration; type: DeclarationType | null | undefined }) {
  const t = useT("customs");
  const lines = d.lines ?? [];
  if (!lines.length) return <Callout tone="info">{t("record.noLines")}</Callout>;
  const lineFields = type?.line_fields ?? [];
  const show = (v: unknown) => (v === true ? t("form.yes") : v === false ? t("form.no") : v === null || v === undefined || v === "" ? "—" : String(v));
  return (
    <div className="overflow-x-auto rounded-card border border-hairline bg-panel">
      <table className="w-full min-w-[720px] border-collapse text-[13px]">
        <caption className="sr-only">{t("form.lines")}</caption>
        <thead>
          <tr className="border-b border-hairline bg-subtle text-start text-[12px] text-ink-4">
            <th scope="col" className="px-3 py-2 text-start font-medium">#</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">{t("form.line.description")}</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">{t("form.line.tariff")}</th>
            <th scope="col" className="px-3 py-2 text-end font-medium">{t("form.line.quantity")}</th>
            <th scope="col" className="px-3 py-2 text-end font-medium">{t("form.line.value")}</th>
            {lineFields.map((f) => (
              <th key={f.key} scope="col" className="px-3 py-2 text-start font-medium">
                {f.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.line_no} className="border-b border-hairline last:border-0">
              <td className="px-3 py-2.5 tabular-nums text-ink-4">{l.line_no}</td>
              <td className="px-3 py-2.5 text-ink">{l.description}</td>
              <td className="mono px-3 py-2.5 text-ink-2">{l.tariff_code ?? "—"}</td>
              <td className="mono px-3 py-2.5 text-end text-ink-2">{l.quantity ? `${l.quantity} ${l.quantity_unit ?? ""}` : "—"}</td>
              <td className="mono px-3 py-2.5 text-end text-ink">{l.value ? `${l.value} ${d.currency ?? ""}` : "—"}</td>
              {lineFields.map((f) => (
                <td key={f.key} className="px-3 py-2.5 text-ink-2">
                  {show(l.data[f.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Events({ d }: { d: Declaration }) {
  const t = useT("customs");
  const events = d.events ?? [];
  if (!events.length) return <Callout tone="info">{d.status === "draft" ? t("events.none") : t("record.noEvents")}</Callout>;
  return (
    <div className="rounded-card border border-hairline bg-panel px-4 py-3 md:px-5">
      <Timeline
        events={events.map((e) => ({
          id: e.id,
          at: `${e.occurred_on}T12:00:00Z`,
          title: (
            <span>
              {e.kind_name}
              {e.ref && <span className="mono ms-1.5 text-ink-3">{e.ref}</span>}
            </span>
          ),
          body: e.note ?? undefined,
          tone: e.effect === "amended" ? "info" : "ok",
        }))}
      />
    </div>
  );
}
