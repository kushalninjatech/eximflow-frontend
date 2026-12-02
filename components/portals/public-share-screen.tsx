"use client";

// POR-01 Shared link view
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Flag, KeyValueList, MoneyText, Skeleton, SkeletonText, useToast } from "@/components/ui";
import { IconAlert, IconClock, IconLock, IconShip, IconVessel } from "@/components/ui/icons";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { usePublicDownload, usePublicShare } from "@/lib/api/share-links";
import { latestMilestone, progressPct, timeline } from "@/lib/api/share-links/logic";
import { DocumentRows, GoneState, JourneyTimeline, LanguageSwitch, Panel, PoweredBy, ProgressBar, PublicHeader, useMilestoneLabel, useViewerFormat } from "./kit";

const dateLong = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });

function Place({ name, code, country, end }: { name: string; code: string; country: string; end?: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn("flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-ink md:text-[17px]", end && "justify-end")}>
        <Flag country={country} size={15} />
        <span className="min-w-0 truncate" title={name}>{name}</span>
      </span>
      <span className="mono text-[12px] text-ink-4">{code}</span>
    </span>
  );
}

export function PublicShareScreen({ token }: { token: string }) {
  const t = useT("portals");
  const toast = useToast();
  const errorText = useErrorText();
  const q = usePublicShare(token);
  const download = usePublicDownload(token);
  const [busy, setBusy] = useState<string | null>(null);
  const milestoneLabel = useMilestoneLabel();
  useViewerFormat();
  const s = q.data;

  if (q.gone || (q.error && !q.isLoading)) {
    const gone = q.gone;
    return (
      <div className="flex min-h-dvh flex-col" data-screen="POR-01">
        <PublicHeader narrow company={t("share.public.title")}>
          <LanguageSwitch />
        </PublicHeader>
        <GoneState
          icon={gone === "revoked" ? <IconLock size={20} /> : gone === "expired" ? <IconClock size={20} /> : <IconAlert size={20} />}
          title={gone === "expired" ? t("share.public.expiredTitle") : gone === "revoked" ? t("share.public.revokedTitle") : gone === "not_found" ? t("share.public.notFoundTitle") : t("share.public.errorTitle")}
          body={gone === "expired" ? t("share.public.expiredGeneric") : gone === "revoked" ? t("share.public.revoked") : gone === "not_found" ? t("share.public.notFound") : errorText(q.error)}
        />
        <PoweredBy />
      </div>
    );
  }

  if (q.isLoading || !s)
    return (
      <div className="flex min-h-dvh flex-col" data-screen="POR-01" aria-busy="true">
        <PublicHeader narrow company="…" />
        <main className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 py-6 md:px-6">
          <h1 className="sr-only">{t("share.public.loading")}</h1>
          <Skeleton className="h-44" rounded="card" />
          <Skeleton className="h-72" rounded="card" />
          <SkeletonText lines={3} />
        </main>
      </div>
    );

  const sh = s.shipment;
  const steps = timeline(sh.milestones);
  const pct = progressPct(sh.milestones);
  const latest = latestMilestone(sh.milestones);
  // The recorded milestone is the truth the timeline shows; the shipment's ATD/ATA fill in when it's missing.
  const departed = sh.milestones.find((m) => m.code === "SAILED")?.actual_at ?? sh.atd;
  const arrived = sh.milestones.find((m) => m.code === "ARRIVED")?.actual_at ?? sh.ata;
  const onDownload = async (id: string) => {
    setBusy(id);
    try {
      const link = await download.mutateAsync(id);
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast(errorText(err), { tone: "block" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col" data-screen="POR-01">
      <PublicHeader narrow company={s.workspace.name} country={s.workspace.country} logo={s.workspace.logo_url} subtitle={t("share.public.sharedWith", { name: s.link.recipient_name })}>
        <LanguageSwitch />
      </PublicHeader>
      <main className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 py-6 md:px-6 md:py-8">
        <section aria-labelledby="share-title" className="flex flex-col gap-5 rounded-panel border border-hairline bg-panel p-5 shadow-raise md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="eyebrow text-ink-4">{t("share.public.sharedBy", { company: s.workspace.name })}</span>
              <h1 id="share-title" className="m-0 flex items-center gap-2 text-[22px] font-semibold tracking-[-0.015em] text-ink md:text-[26px]">
                <span className="mono">{sh.ref}</span>
              </h1>
              <span className="text-[13px] text-ink-3">
                {sh.buyer_po_ref ? t("share.public.yourPo", { ref: sh.buyer_po_ref }) : null}
                {sh.buyer_po_ref ? " · " : ""}
                {sh.goods}
              </span>
            </div>
            {latest && (
              <div className="flex items-center gap-2 rounded-full border border-ok-line bg-ok-tint px-3 py-1.5 text-[13px] text-ok-ink">
                <IconShip size={14} />
                <span>
                  {milestoneLabel(latest.code)} · {formatDateTime(latest.actual_at!)}
                  {latest.location ? `, ${latest.location}` : ""}
                </span>
              </div>
            )}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-3">
            <Place {...sh.origin} />
            <span aria-hidden="true" className="flex items-center gap-1 text-ink-4">
              <span className="h-px w-3 bg-line sm:w-6 md:w-16" />
              <IconVessel size={16} />
              <span className="h-px w-3 bg-line sm:w-6 md:w-16" />
            </span>
            <span className="min-w-0 justify-self-end text-end">
              <Place {...sh.destination} end />
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <ProgressBar pct={pct} label={t("share.public.progress", { pct })} />
            <span className="text-[12px] text-ink-4">{t("share.public.progress", { pct })}</span>
          </div>
          <KeyValueList
            className="max-sm:grid-cols-2"
            items={[
              { key: "etd", label: departed ? t("share.public.departed") : t("share.public.etd"), value: departed ? formatDateTime(departed) : sh.etd ? dateLong(sh.etd) : null },
              { key: "eta", label: arrived ? t("share.public.arrived") : t("share.public.eta"), value: arrived ? formatDateTime(arrived) : sh.eta ? dateLong(sh.eta) : null },
              { key: "carrier", label: t("share.public.carrier"), value: sh.carrier },
              { key: "vessel", label: sh.mode === "air" ? t("share.public.flight") : t("share.public.vessel"), value: [sh.vessel, sh.voyage].filter(Boolean).join(" · ") || null },
            ]}
          />
        </section>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Panel title={t("share.public.timeline")}>
            <JourneyTimeline steps={steps} label={t("share.public.timeline")} />
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel title={t("share.public.documents")}>
              {s.documents.length ? (
                <DocumentRows docs={s.documents} onDownload={s.link.allow_download ? onDownload : undefined} busyId={busy} downloadLabel={t("share.public.download")} />
              ) : (
                <p className="m-0 py-2 text-[13px] text-ink-4">{t("share.public.noDocuments")}</p>
              )}
              {!s.link.allow_download && s.documents.length > 0 && <p className="m-0 pt-2 text-[12px] text-ink-4">{t("share.public.noDownloads")}</p>}
            </Panel>
            {sh.containers.length > 0 && (
              <Panel title={t("share.public.containers")}>
                <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
                  {sh.containers.map((c) => (
                    <li key={c.no} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                      <span className="mono font-medium text-ink">{c.no}</span>
                      <span className="text-ink-3">{c.type}</span>
                      <span className="mono text-[12px] text-ink-4">{c.seal ? t("share.public.seal", { seal: c.seal }) : ""}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {sh.invoice_value && (
              <Panel title={t("share.public.commercial")}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] text-ink-3">{t("share.public.invoiceValue")}</span>
                  <MoneyText amount={sh.invoice_value.amount} currency={sh.invoice_value.currency} size="lg" />
                </div>
              </Panel>
            )}
          </div>
        </div>
      </main>
      <PoweredBy>
        {s.link.note && <p className="m-0 max-w-lg text-[13px] text-ink-3">“{s.link.note}”</p>}
        <span>{t("share.public.expires", { date: dateLong(s.link.expires_at) })}</span>
      </PoweredBy>
    </div>
  );
}
