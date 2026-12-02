"use client";

// SHP-21 Share link (P1): a read-only link to the whole shipment (tracks, milestones, documents list) or a set of
// documents, with an expiry (14 days by default, 90 at most) and amounts only when finance allows. Creating a link
// sends nothing: copying it and passing it on is the person's own act. Existing links show views and can be revoked.
// MOCK: GET /share-links, POST /share-links and DELETE /share-links/{id} are not in openapi.json yet.
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { Button, Checkbox, DateInput, Dialog, IconCopy, RadioGroup, TextInput, useToast } from "@/components/ui";
import { formatDate, formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useCreateShareLink, useRevokeShareLink, useShareLinks, useShipmentDocuments, type ShareScope } from "@/lib/api/shipments";
import { SHARE_DEFAULT_DAYS, SHARE_MAX_DAYS, shareLinkActive, validateShareLink } from "@/lib/api/shipments/logic";
import { looseT, useShipT } from "../i18n";
import type { ShipmentRecordCtx } from "../record/context";
import { DialogError, useResetOnOpen } from "./common";

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function ShareDialog({ ctx, open, onClose }: { ctx: ShipmentRecordCtx; open: boolean; onClose: () => void }) {
  const t = useShipT();
  const l = looseT(t);
  const toast = useToast();
  const formId = useId();
  const d = ctx.detail;
  const links = useShareLinks(ctx.id, { enabled: open });
  const docs = useShipmentDocuments(ctx.id, { enabled: open });
  const create = useCreateShareLink(ctx.id);
  const revoke = useRevokeShareLink(ctx.id);
  const [scope, setScope] = useState<ShareScope>("shipment");
  const [docIds, setDocIds] = useState<string[]>([]);
  const [amounts, setAmounts] = useState(false);
  const now = useNow(60_000);
  const [expires, setExpires] = useState<string | null>(() => isoDay(Date.now() + SHARE_DEFAULT_DAYS * 86_400_000));
  const [label, setLabel] = useState("");
  const [tried, setTried] = useState(false);

  useResetOnOpen(open ? "open" : null, () => {
    setScope("shipment");
    setDocIds([]);
    setAmounts(false);
    setExpires(isoDay(now + SHARE_DEFAULT_DAYS * 86_400_000));
    setLabel("");
    setTried(false);
  });
  useEffect(() => {
    if (open) {
      create.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clear the last attempt's error when it opens
  }, [open]);

  const expiresAt = expires ? `${expires}T23:59:59Z` : "";
  const req = { subject_type: "shipment" as const, subject_id: d.id, scope, document_ids: scope === "document_set" ? docIds : [], show_amounts: amounts && ctx.canFinance, expires_at: expiresAt, label: label || null };
  const issues = validateShareLink(req, now);

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* clipboard blocked: the link stays visible to copy by hand */
    }
    toast(t("share.copied"), { tone: "info", duration: 2000 });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (issues.length) return;
    create.mutate({ scope: req.scope, document_ids: req.document_ids, show_amounts: req.show_amounts, expires_at: req.expires_at, label: req.label }, {
      onSuccess: (link) => {
        void copy(link.url);
        toast(t("share.created"), { tone: "ok", description: t("share.createdNote") });
        setLabel("");
      },
    });
  };

  const list = links.data ?? [];
  const docList = docs.data?.items ?? [];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t("share.title", { ref: d.ref })}
      description={t("share.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("share.done")}
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={create.isPending}>
            {t("share.create")}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4" data-screen="SHP-21">
        <RadioGroup<ShareScope>
          label={t("share.scope")}
          value={scope}
          onChange={setScope}
          variant="cards"
          orientation="horizontal"
          options={[
            { value: "shipment", label: t("share.scopeShipment"), description: t("share.scopeShipmentHint") },
            { value: "document_set", label: t("share.scopeDocs"), description: t("share.scopeDocsHint") },
          ]}
        />
        {scope === "document_set" && (
          <fieldset className="m-0 flex flex-col gap-2 rounded-card border border-line p-3">
            <legend className="px-1 text-[12.5px] font-medium text-ink-3">{t("share.pickDocs")}</legend>
            {docList.length === 0 ? (
              <p className="m-0 text-[13px] text-ink-4">{t("share.noDocs")}</p>
            ) : (
              docList.map((doc) => <Checkbox key={doc.id} label={`${doc.document_type_code} · ${doc.doc_number ?? doc.original_filename}`} checked={docIds.includes(doc.id)} onChange={(on) => setDocIds((p) => (on ? [...p, doc.id] : p.filter((x) => x !== doc.id)))} />)
            )}
            {tried && issues.some((i) => i.field === "document_ids") && <p role="alert" className="m-0 text-[12.5px] text-block-ink">{l("planning.issue.nothing", "")}</p>}
          </fieldset>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput label={t("share.expires")} value={expires} onChange={setExpires} min={isoDay(now + 86_400_000)} max={isoDay(now + SHARE_MAX_DAYS * 86_400_000)} hint={t("share.expiresHint", { days: SHARE_MAX_DAYS })} error={tried ? l(`planning.issue.${issues.find((i) => i.field === "expires_at")?.code ?? "_"}`, issues.find((i) => i.field === "expires_at")?.message ?? "") || undefined : undefined} />
          <TextInput label={t("share.label")} optional value={label} onChange={setLabel} placeholder={t("share.labelPlaceholder")} maxLength={80} />
        </div>
        {ctx.canFinance && <Checkbox label={t("share.amounts")} description={t("share.amountsHint")} checked={amounts} onChange={setAmounts} />}
        <DialogError error={create.error} />
      </form>

      <section className="mt-6 border-t border-hairline pt-4">
        <h3 className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-4">{t("share.existing")}</h3>
        {list.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-4">{t("share.none")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
            {list.map((link) => {
              const active = shareLinkActive(link, now);
              return (
                <li key={link.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className={cn("truncate text-[13px] font-medium", active ? "text-ink" : "text-ink-4 line-through decoration-ink-5")}>{link.label ?? (link.scope === "shipment" ? t("share.scopeShipment") : t("share.docCount", { count: link.document_ids.length }))}</div>
                    <div suppressHydrationWarning className="text-[12px] text-ink-4">
                      {[link.revoked_at ? t("share.revoked") : active ? t("share.expiresOn", { date: formatDate(link.expires_at) }) : t("share.expired"), t("share.views", { count: link.view_count }), link.show_amounts ? t("share.withAmounts") : null, formatRelative(link.created_at)].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {active && (
                    <>
                      <Button size="sm" variant="secondary" icon={<IconCopy size={13} />} onClick={() => copy(link.url)}>
                        {t("share.copy")}
                      </Button>
                      <Button size="sm" variant="danger" loading={revoke.isPending && revoke.variables === link.id} onClick={() => revoke.mutate(link.id, { onSuccess: () => toast(t("share.revokedToast"), { tone: "ok" }) })}>
                        {t("share.revoke")}
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Dialog>
  );
}
