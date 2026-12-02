"use client";

// Findings of the document check (DOC-09, DOC-13, DOC-05): what disagrees with what, how much it matters, and the
// decisions — accept (it's fine as it is), dismiss (with a note), or request a corrected document from whoever
// issued it. A correction request goes to Approvals; nothing is sent from here.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { usePermission } from "@/lib/permissions";
import { StatusText } from "@/components/patterns";
import { Button, Checkbox, Combobox, Dialog, Textarea, type Option } from "@/components/ui";
import { IconCheck, IconClose, IconMail } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useContacts, useDecideDiscrepancy, useParties, useRequestCorrection, type Discrepancy } from "@/lib/api/documents";
import { DISCREPANCY_STATUS_TONE, SEVERITY_TONE, canDecideDiscrepancy, humanSource } from "@/lib/api/documents/logic";
import { useDocT, useErrorCopy } from "./shared";

export function showValue(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(showValue).join(" / ");
  if (typeof v === "object") return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${showValue(x)}`).join(", ");
  return String(v);
}

export function DiscrepancyCard({ d, compact, onShow, issuerPartyId, className }: { d: Discrepancy; compact?: boolean; onShow?: (d: Discrepancy) => void; issuerPartyId?: string | null; className?: string }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const canDecide = usePermission("trade:write");
  const decide = useDecideDiscrepancy();
  const [dismissing, setDismissing] = useState(false);
  const [note, setNote] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const open = d.status === "open";
  const allowed = canDecideDiscrepancy(d).ok && canDecide;
  const sources = d.sources as { source?: string; value?: unknown; document_id?: string | null }[];

  const run = (decision: "accept" | "dismiss", n?: string) =>
    decide.mutate(
      { id: d.id, decision, note: n ?? null },
      {
        onSuccess: () => toast(decision === "accept" ? t("findings.accepted", { rule: d.rule_name }) : t("findings.dismissed", { rule: d.rule_name })),
        onError: (e) => toast(errorText(e), { tone: "block" }),
      },
    );

  return (
    <article className={cn("flex flex-col gap-2 rounded-card border bg-panel px-3.5 py-3", open && d.severity === "blocking" ? "border-block-line" : open && d.severity === "warning" ? "border-warn-line" : "border-hairline", className)}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="m-0 text-[13.5px] font-medium leading-5 text-ink">{d.rule_name}</h4>
          <p className="m-0 text-[12px] text-ink-4">{[d.subject_source ? sourceName(d.subject_source) : null, formatRelative(d.updated_at)].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <StatusText tone={SEVERITY_TONE[d.severity]}>{t(`severity.${d.severity}`)}</StatusText>
          {!open && <StatusText tone={DISCREPANCY_STATUS_TONE[d.status]}>{t(`discrepancyStatus.${d.status}`)}</StatusText>}
        </span>
      </header>
      <p className="m-0 text-[13px] leading-5 text-ink-2">{d.explanation}</p>
      {!compact && sources.length > 0 && (
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-control bg-subtle px-2.5 py-2 text-[12.5px]">
          {sources.map((s, i) => (
            <div key={i} className="contents">
              <dt className="text-ink-4">{s.source ? sourceName(s.source) : t("findings.source")}</dt>
              <dd className="mono m-0 truncate text-ink-2" title={showValue(s.value)}>
                {s.value === null || s.value === undefined || s.value === "" ? t("findings.notStated") : showValue(s.value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {d.suggested_fix && open && <p className="m-0 text-[12.5px] leading-[18px] text-ink-3">{t("findings.fix", { fix: d.suggested_fix })}</p>}
      {d.resolution_note && !open && <p className="m-0 text-[12.5px] text-ink-4">{t("findings.note", { note: d.resolution_note })}</p>}
      {open && allowed && !dismissing && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <Button size="sm" variant="secondary" icon={<IconCheck size={13} />} onClick={() => run("accept")} disabled={decide.isPending}>
            {t("findings.accept")}
          </Button>
          <Button size="sm" variant="ghost" icon={<IconClose size={13} />} onClick={() => setDismissing(true)}>
            {t("findings.dismiss")}
          </Button>
          <Button size="sm" variant="ghost" icon={<IconMail size={13} />} onClick={() => setCorrecting(true)}>
            {t("findings.requestCorrection")}
          </Button>
          {onShow && d.subject_document_id && (
            <button type="button" onClick={() => onShow(d)} className="ms-auto text-[12.5px] font-medium text-action hover:underline max-md:min-h-11">
              {t("findings.show")}
            </button>
          )}
        </div>
      )}
      {dismissing && (
        <form
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) return;
            run("dismiss", note.trim());
            setDismissing(false);
          }}
        >
          <Textarea label={t("findings.dismissNote")} value={note} onChange={setNote} rows={2} autoFocus placeholder={t("findings.dismissPlaceholder")} />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDismissing(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" variant="primary" type="submit" disabled={!note.trim()}>
              {t("findings.dismissConfirm")}
            </Button>
          </div>
        </form>
      )}
      {correcting && <CorrectionDialog d={d} defaultPartyId={issuerPartyId ?? null} onClose={() => setCorrecting(false)} />}
    </article>
  );
}

export function CorrectionDialog({ d, defaultPartyId, onClose }: { d: Discrepancy; defaultPartyId: string | null; onClose: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const router = useRouter();
  const errorText = useErrorCopy();
  const request = useRequestCorrection();
  const [q, setQ] = useState("");
  const parties = useParties(q);
  const [partyId, setPartyId] = useState(defaultPartyId ?? "");
  const contacts = useContacts(partyId || null);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [note, setNote] = useState(d.suggested_fix ? t("findings.correctionNote", { rule: d.rule_name, fix: d.suggested_fix }) : "");
  const [error, setError] = useState<string | null>(null);
  const options = useMemo<Option[]>(() => (parties.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.country ?? undefined })), [parties.data]);
  const chosen = picked ?? (contacts.data ?? []).filter((c) => c.is_primary).map((c) => c.id);

  const run = async () => {
    if (!partyId) return setError(t("findings.recipientRequired"));
    setError(null);
    try {
      await request.mutateAsync({ id: d.id, body: { recipient_party_id: partyId, recipient_contact_ids: chosen, note: note.trim() || null } });
      toast(t("findings.correctionQueued"), { tone: "ok", description: t("findings.correctionQueuedHint"), action: { label: t("findings.openApprovals"), onClick: () => router.push("/approvals") } });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      dismissible={!request.isPending}
      title={t("findings.correctionTitle")}
      description={t("findings.correctionDescription")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={request.isPending}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={run} loading={request.isPending}>
            {t("findings.correctionConfirm")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <p className="m-0 rounded-control bg-subtle px-3 py-2 text-[13px] leading-[18px] text-ink-2">
          <span className="font-medium">{d.rule_name}.</span> {d.explanation}
        </p>
        <Combobox
          label={t("findings.recipient")}
          value={partyId}
          onChange={(v) => {
            setPartyId(v);
            setPicked(null);
          }}
          options={options}
          onQueryChange={setQ}
          serverFiltered
          loading={parties.isFetching}
          placeholder={t("findings.recipientPlaceholder")}
        />
        {partyId && (
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1 p-0 text-[13px] font-medium text-ink-2">{t("findings.contacts")}</legend>
            {(contacts.data ?? []).length === 0 ? (
              <p className="m-0 text-[12.5px] text-ink-4">{contacts.isLoading ? t("findings.loadingContacts") : t("findings.noContacts")}</p>
            ) : (
              (contacts.data ?? []).map((c) => (
                <Checkbox
                  key={c.id}
                  checked={chosen.includes(c.id)}
                  onChange={(on) => setPicked(on ? [...chosen, c.id] : chosen.filter((x) => x !== c.id))}
                  label={c.name}
                  description={c.email ?? undefined}
                />
              ))
            )}
          </fieldset>
        )}
        <Textarea label={t("findings.message")} value={note} onChange={setNote} rows={3} maxLength={1000} />
        <p className="m-0 text-[12.5px] text-ink-4">
          {t("findings.approvalNote")}{" "}
          <Link href="/approvals" className="font-medium text-action hover:underline">
            {t("findings.openApprovals")}
          </Link>
        </p>
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

/** "invoice" → "Invoice" (the check names sources in lower case). */
function sourceName(source: string): string {
  const s = humanSource(source);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
