"use client";

// SHP-21 Share link: a read-only, expiring link to a shipment or to chosen documents for someone outside.
// Creating it is the person's own act (their click is the approval). The token is shown once.
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { Button, Checkbox, Combobox, DateInput, Dialog, DialogBody, EmailInput, Pill, Segmented, Switch, TextInput, Textarea, useToast, type Option } from "@/components/ui";
import { IconCheck, IconCopy, IconLink } from "@/components/ui/icons";
import { useResetOnOpen } from "@/components/risk/kit";
import { StatusText } from "@/components/patterns";
import { useT } from "@/lib/i18n";
import { useNow } from "@/lib/use-now";
import { useErrorText } from "@/lib/i18n/errors";
import { usePermission } from "@/lib/permissions";
import { formatDate, formatRelative } from "@/lib/format";
import { useCreateShareLink, useRevokeShareLink, useShareLinks, type ShareLinkCreate, type ShareLinkCreated, type ShareSubjectType } from "@/lib/api/share-links";
import { EXPIRY_PRESETS, expiryFromPreset, isShareable, linkStatus, linkTone, validateShareLink } from "@/lib/api/share-links/logic";
import { useShipmentDocumentOptions, useShipmentSearch } from "@/lib/api/risk/lookups";

type Expiry = `${(typeof EXPIRY_PRESETS)[number]}` | "date";

export function ShareLinkDialog({ open, onClose, shipment: fixed }: { open: boolean; onClose: () => void; shipment?: { id: string; ref: string } | null }) {
  const t = useT("portals");
  const toast = useToast();
  const errorText = useErrorText();
  const canWrite = usePermission("trade:write");
  const [shipment, setShipment] = useState<{ id: string; ref: string } | null>(fixed ?? null);
  const [shipQ, setShipQ] = useState("");
  const ships = useShipmentSearch(shipQ);
  const [subject, setSubject] = useState<ShareSubjectType>("shipment");
  const [docIds, setDocIds] = useState<string[]>([]);
  const [recipient, setRecipient] = useState("");
  const [email, setEmail] = useState("");
  const [commercial, setCommercial] = useState(false);
  const [download, setDownload] = useState(true);
  const [note, setNote] = useState("");
  const [expiry, setExpiry] = useState<Expiry>("7");
  const [date, setDate] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<ShareLinkCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const docs = useShipmentDocumentOptions(shipment?.id);
  const links = useShareLinks({ shipment_id: shipment?.id }, { enabled: open && !!shipment });
  const create = useCreateShareLink();
  const now = useNow(60_000);
  const revoke = useRevokeShareLink();

  useResetOnOpen(open, () => {
      setShipment(fixed ?? null);
      setSubject("shipment");
      setDocIds([]);
      setRecipient("");
      setEmail("");
      setCommercial(false);
      setDownload(true);
      setNote("");
      setExpiry("7");
      setDate(null);
      setErrors({});
      setCreated(null);
      setCopied(false);
  });

  const expiresAt = expiry === "date" ? (date ? new Date(`${date}T23:59:59Z`).toISOString() : "") : expiryFromPreset(Number(expiry), now);
  const body = (): ShareLinkCreate => ({
    subject_type: subject,
    shipment_id: shipment?.id ?? "",
    document_ids: subject === "document_set" ? docIds : [],
    recipient_name: recipient.trim(),
    recipient_email: email.trim() || null,
    show_commercial: commercial,
    allow_download: download,
    note: note.trim() || null,
    expires_at: expiresAt,
  });
  const docRows = useMemo(() => docs.data ?? [], [docs.data]);

  const submit = async () => {
    const b = body();
    const issues = validateShareLink(b, docRows);
    if (issues.length) {
      setErrors(Object.fromEntries(issues.map((i) => [i.field.startsWith("document_ids") ? "document_ids" : i.field, t(`share.issues.${i.code}`)])));
      return;
    }
    setErrors({});
    try {
      const r = await create.mutateAsync(b);
      setCreated(r);
    } catch (err) {
      setErrors({ form: errorText(err) });
    }
  };

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      toast(t("share.copied"), { tone: "ok" });
    } catch {
      /* clipboard blocked: the field is selectable */
    }
  };

  const shipOptions: Option[] = (ships.data ?? []).map((s) => ({ value: s.id, label: s.ref, hint: s.buyer_name ?? undefined }));
  const existing = links.items;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={created ? t("share.createdTitle") : t("share.title")}
      description={created ? t("share.tokenOnce") : t("share.help")}
      dismissible={!create.isPending}
      footer={
        <>
          {created ? (
            <Button variant="primary" onClick={onClose}>
              {t("share.done")}
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose} disabled={create.isPending}>
                {t("common.cancel")}
              </Button>
              {canWrite && (
                <Button variant="primary" icon={<IconLink size={14} />} loading={create.isPending} onClick={submit}>
                  {t("share.actions.create")}
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <DialogBody>
        {created ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-stretch gap-2">
              <TextInput label={t("share.linkLabel")} labelHidden value={created.url} onChange={() => undefined} readOnly mono onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1" />
              <Button variant="primary" icon={copied ? <IconCheck size={14} /> : <IconCopy size={14} />} onClick={copy} className="max-md:h-11">
                {copied ? t("share.copiedShort") : t("share.actions.copy")}
              </Button>
            </div>
            <p className="m-0 text-[12.5px] text-ink-3">{t("share.createdFor", { name: created.recipient_name, date: formatDate(created.expires_at, { day: "numeric", month: "short", year: "numeric" }) })}</p>
          </div>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {!fixed && (
              <Combobox
                label={t("share.fields.shipment")}
                value={shipment?.id ?? ""}
                onChange={(id, o) => setShipment(id ? { id, ref: o?.label ?? id } : null)}
                selectedOption={shipment ? { value: shipment.id, label: shipment.ref } : undefined}
                options={shipOptions}
                onQueryChange={setShipQ}
                serverFiltered
                loading={ships.isFetching}
                required
                error={errors.shipment_id}
              />
            )}
            <div className="flex flex-col gap-2">
              <span className="text-[12.5px] font-medium text-ink-2">{t("share.what")}</span>
              <Segmented label={t("share.what")} value={subject} onChange={setSubject} items={(["shipment", "document_set"] as ShareSubjectType[]).map((k) => ({ key: k, label: t(`share.subject.${k}`) }))} />
            </div>
            <Switch checked={commercial} onChange={setCommercial} label={t("share.fields.showCommercial")} description={t("share.commercialHelp")} />
            {subject === "document_set" && (
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1 text-[12.5px] font-medium text-ink-2">{t("share.documents")}</legend>
                {!shipment ? (
                  <p className="m-0 text-[13px] text-ink-4">{t("share.pickShipmentFirst")}</p>
                ) : docRows.length === 0 ? (
                  <p className="m-0 text-[13px] text-ink-4">{docs.isLoading ? t("share.loadingDocs") : t("share.noDocs")}</p>
                ) : (
                  <ul className="m-0 flex list-none flex-col divide-y divide-hairline rounded-control border border-hairline p-0">
                    {docRows.map((d) => {
                      const final = isShareable(d);
                      const blocked = !final || (d.commercial && !commercial);
                      return (
                        <li key={d.id} className={cn("flex items-center gap-3 px-3 py-2", blocked && "opacity-70")}>
                          <Checkbox
                            checked={docIds.includes(d.id)}
                            disabled={blocked}
                            onChange={(on) => setDocIds((ids) => (on ? [...ids, d.id] : ids.filter((x) => x !== d.id)))}
                            label={`${d.type_label}${d.number ? ` · ${d.number}` : ""}`}
                            description={!final ? t("share.draftNote") : d.commercial && !commercial ? t("share.commercialNote") : undefined}
                          />
                          {!final && <Pill className="ms-auto">{t("share.draft")}</Pill>}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {errors.document_ids && <span className="text-[12px] text-block-ink">{errors.document_ids}</span>}
              </fieldset>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label={t("share.fields.recipient")} value={recipient} onChange={setRecipient} required error={errors.recipient_name} placeholder={t("share.recipientPlaceholder")} />
              <EmailInput label={t("share.fields.email")} value={email} onChange={setEmail} error={errors.recipient_email} hint={t("share.emailHelp")} />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[12.5px] font-medium text-ink-2">{t("share.expiry.label")}</span>
              <div className="flex flex-wrap items-center gap-2">
                <Segmented label={t("share.expiry.label")} value={expiry} onChange={setExpiry} items={[...EXPIRY_PRESETS.map((d) => ({ key: String(d) as Expiry, label: t("share.expiry.preset", { days: d }) })), { key: "date" as Expiry, label: t("share.expiry.date") }]} />
                {expiry === "date" && <DateInput label={t("share.expiry.date")} labelHidden value={date} onChange={setDate} min={new Date(now).toISOString().slice(0, 10)} max={new Date(now + 90 * 86_400_000).toISOString().slice(0, 10)} />}
              </div>
              {errors.expires_at && <span className="text-[12px] text-block-ink">{errors.expires_at}</span>}
            </div>
            <Checkbox checked={download} onChange={setDownload} label={t("share.fields.allowDownload")} />
            <Textarea label={t("share.fields.note")} value={note} onChange={setNote} rows={2} optional maxLength={300} />
            {errors.form && (
              <p role="alert" className="m-0 text-[12.5px] text-block-ink">
                {errors.form}
              </p>
            )}
          </form>
        )}
        {shipment && existing.length > 0 && (
          <section aria-labelledby="existing-links" className="mt-5 flex flex-col gap-2 border-t border-hairline pt-4">
            <h3 id="existing-links" className="m-0 text-[13px] font-semibold text-ink">
              {t("share.existing", { ref: shipment.ref })}
            </h3>
            <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
              {existing.map((l) => {
                const st = linkStatus(l);
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[13px] font-medium text-ink">{l.recipient_name}</span>
                      <span className="text-[12px] text-ink-4">
                        {t(`share.subject.${l.subject_type}`)} · {t("share.views", { count: l.view_count })} · {st === "active" ? t("share.expiresIn", { when: formatRelative(l.expires_at) }) : formatDate(l.expires_at)} · …{l.token_hint}
                      </span>
                    </span>
                    <StatusText tone={linkTone(st)}>{t(`share.status.${st}`)}</StatusText>
                    {st === "active" && canWrite && (
                      <Button size="sm" variant="danger" onClick={() => revoke.mutate(l.id, { onSuccess: () => toast(t("share.revoked", { name: l.recipient_name })), onError: (e) => toast(errorText(e), { tone: "block" }) })}>
                        {t("share.actions.revoke")}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </DialogBody>
    </Dialog>
  );
}
