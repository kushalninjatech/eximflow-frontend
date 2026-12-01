"use client";

// SHP-03g Customs — where clearance stands without leaving the shipment: the latest declaration (named by the
// country pack: "Shipping bill", "EEI", "Export declaration (MRN)", a bill of entry for imports), the broker's job
// with its checklist versions and charges, and every declaration. Changes happen in the customs module (links out).
import Link from "next/link";
import { cn } from "@/lib/cn";
import { ButtonLink, EmptyState, IconExternal, KeyValueList, MoneyText } from "@/components/ui";
import { formatDate, formatRelative } from "@/lib/format";
import { packTerm } from "@/lib/packs";
import { customsStatus, relatedHref, useShipmentCustomsDeclarations, useShipmentCustomsJob } from "@/lib/api/shipments";
import { looseT, useShipLabels, useShipT } from "../i18n";
import { useShipmentRecord } from "../record/context";
import { Section, SectionState, TabTitle } from "./section";

export function CustomsTab() {
  const t = useShipT();
  const L = useShipLabels();
  const l = looseT(t);
  const ctx = useShipmentRecord();
  const d = ctx.detail;
  const decls = useShipmentCustomsDeclarations(ctx.id);
  const job = useShipmentCustomsJob(ctx.id);
  const list = decls.data?.items ?? [];
  const status = customsStatus(list);
  const isImport = d.trade_direction === "import";
  // The declaring country: ours for exports (origin), the destination's pack for imports into us.
  const country = isImport ? (d.pod?.slice(0, 2) ?? d.destination_country) : (d.origin_country ?? d.pol?.slice(0, 2) ?? null);
  const declName = packTerm(country, isImport ? "importDeclaration" : "exportDeclaration");
  const latest = status.latest;
  const j = job.data;
  const customsHref = relatedHref.customsJob(ctx.id);

  return (
    <div className="flex flex-col gap-4" data-screen="SHP-03g">
      <TabTitle screen="SHP-03g">{t("record.tabs.customs")}</TabTitle>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Section
          title={declName}
          actions={
            <ButtonLink href={customsHref} size="sm" variant="secondary" iconEnd={<IconExternal size={12} />}>
              {t("customs.openJob")}
            </ButtonLink>
          }
        >
          <SectionState loading={decls.isLoading} error={decls.error} onRetry={() => decls.refetch()} />
          {!decls.isLoading && !latest && (
            <EmptyState compact title={t("customs.none", { declaration: declName })} action={ctx.canWrite ? <ButtonLink href={`${customsHref}&new=1`} size="sm" variant="action">{t("customs.newDeclaration")}</ButtonLink> : undefined}>
              {t("customs.noneBody")}
            </EmptyState>
          )}
          {latest && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="mono text-[18px] font-semibold text-ink">{latest.number ?? t("customs.notFiled")}</span>
                <span className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium", status.cleared ? "text-ok-ink" : latest.status === "filed" ? "text-warn-ink" : "text-ink-3")}>
                  <span aria-hidden="true" className={cn("size-[7px] rounded-full", status.cleared ? "bg-ok" : latest.status === "filed" ? "bg-warn" : "bg-ink-5")} />
                  {l(`customs.status.${latest.status}`, latest.status)}
                </span>
                <span className="text-[12px] text-ink-4">{t("customs.regulatory", { state: L.state("regulatory", d.tracks.regulatory.state, d.tracks.regulatory.label) })}</span>
              </div>
              <KeyValueList
                items={[
                  { key: "type", label: t("customs.type"), value: latest.type_name },
                  { key: "office", label: t("customs.office"), value: latest.customs_office },
                  { key: "date", label: t("customs.date"), value: latest.declaration_date ? formatDate(latest.declaration_date) : null },
                  { key: "cleared", label: t("customs.cleared"), value: latest.cleared_on ? formatDate(latest.cleared_on) : null },
                  { key: "exit", label: isImport ? t("customs.released") : t("customs.exited"), value: latest.exited_on ? `${formatDate(latest.exited_on)}${latest.exit_ref ? ` · ${latest.exit_ref}` : ""}` : null },
                  { key: "value", label: t("customs.value"), value: latest.value && latest.currency ? <MoneyText amount={latest.value} currency={latest.currency} hidden={!ctx.canFinance} /> : null },
                ]}
              />
            </div>
          )}
        </Section>

        <Section title={t("customs.job")} description={j?.broker_name ? t("customs.broker", { name: j.broker_name }) : undefined}>
          <SectionState loading={job.isLoading} error={job.error} onRetry={() => job.refetch()} />
          {j && !j.exists && <p className="m-0 text-[13px] text-ink-4">{t("customs.noJob")}</p>}
          {j?.exists && (
            <div className="flex flex-col gap-3">
              <KeyValueList
                layout="rows"
                items={[
                  { key: "ref", label: t("customs.jobRef"), value: j.broker_job_ref ? <span className="mono">{j.broker_job_ref}</span> : null },
                  { key: "checklist", label: t("customs.checklist"), value: j.checklist_status ? l(`customs.checklistStatus.${j.checklist_status}`, j.checklist_status) : null },
                  ...j.charge_totals.map((c) => ({ key: `charge-${c.currency}`, label: t("customs.charges"), value: <MoneyText amount={c.amount} currency={c.currency} hidden={!ctx.canFinance} /> })),
                ]}
              />
              {j.checklists.length > 0 && (
                <ul className="m-0 flex list-none flex-col divide-y divide-hairline border-t border-hairline p-0">
                  {[...j.checklists]
                    .sort((a, b) => b.version_no - a.version_no)
                    .map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2 text-[13px]">
                        <span className="mono w-8 shrink-0 text-ink-4">v{c.version_no}</span>
                        <Link href={relatedHref.document(c.document_id)} className="min-w-0 flex-1 truncate text-ink hover:text-action">
                          {c.file_name ?? t("customs.checklistFile")}
                        </Link>
                        <span suppressHydrationWarning className="shrink-0 text-[12px] text-ink-4">{formatRelative(c.created_at)}</span>
                        <span className={cn("w-20 shrink-0 text-end text-[12px] font-medium", c.status === "approved" ? "text-ok-ink" : c.status === "returned" ? "text-block-ink" : "text-ink-3")}>{l(`customs.checklistStatus.${c.status}`, c.status)}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </Section>
      </div>

      {list.length > 1 && (
        <Section title={t("customs.all")} count={list.length}>
          <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
            {list.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 py-2 text-[13px]">
                <Link href={relatedHref.declaration(x.id)} className="mono min-w-0 flex-1 truncate text-ink hover:text-action">
                  {x.number ?? x.type_code}
                </Link>
                <span className="text-ink-3">{x.type_name}</span>
                <span className="w-24 text-end text-[12px] text-ink-4">{l(`customs.status.${x.status}`, x.status)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
