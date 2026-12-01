"use client";

// POR-03 Upload (lands as "Received, pending review"; never becomes a document by itself) and POR-04 Update
// milestone (journey order and time checked before sending).
import { useEffect, useState } from "react";
import { Button, DateTimeInput, Dialog, DialogFooter, FileDrop, Select, TextInput, Textarea, formatBytes } from "@/components/ui";
import { IconFile } from "@/components/ui/icons";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { isApiError } from "@/lib/api/core/errors";
import type { ExternalUserKind, MilestoneCode, MilestoneInput, PortalMilestone, PortalUploadInput, UploadKind } from "@/lib/api/portals";
import { CAPABILITIES, MILESTONE_ORDER, UPLOAD_MAX_BYTES, milestoneIssues, nextMilestones, uploadIssues } from "@/lib/api/portals/logic";
import { useMilestoneLabel } from "./kit";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.xlsx,.docx";

export function UploadDialog({ open, onClose, kind, kinds, recordRef, defaultKind, onSubmit }: { open: boolean; onClose: () => void; kind: ExternalUserKind; kinds: UploadKind[]; recordRef: string; defaultKind?: UploadKind; onSubmit: (input: PortalUploadInput) => Promise<unknown> }) {
  const t = useT("portals");
  const errorText = useErrorText();
  const [docKind, setDocKind] = useState<UploadKind>(defaultKind ?? kinds[0]);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setDocKind(defaultKind ?? kinds[0]);
      setFile(null);
      setNote("");
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open
  }, [open]);
  const submit = async () => {
    const issues = uploadIssues(kind, { kind: docKind, file: file ? { name: file.name, size: file.size, type: file.type } : null });
    if (issues.length) return setErrors(Object.fromEntries(issues.map((i) => [i.field, t(`portal.issues.upload.${i.code}`)])));
    setBusy(true);
    setErrors({});
    try {
      await onSubmit({ kind: docKind, file: file!, note: note.trim() || null });
      onClose();
    } catch (err) {
      setErrors({ file: isApiError(err) && err.code === "shipment_closed" ? t("portal.issues.shipmentClosed") : errorText(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("portal.upload.title", { ref: recordRef })}
      description={t("portal.upload.body")}
      dismissible={!busy}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            {t("portal.upload.send")}
          </Button>
        </DialogFooter>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Select label={t("portal.upload.kind")} value={docKind} onChange={(v) => setDocKind(v as UploadKind)} options={kinds.map((k) => ({ value: k, label: t(`portal.uploadKind.${k}`) }))} required error={errors.kind} />
        {file ? (
          <div className="flex items-center gap-3 rounded-control border border-hairline bg-subtle px-3 py-2.5">
            <IconFile size={16} className="text-ink-3" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[13px] font-medium text-ink">{file.name}</span>
              <span className="text-[12px] text-ink-4">{formatBytes(file.size)}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => setFile(null)}>
              {t("portal.upload.change")}
            </Button>
          </div>
        ) : (
          <FileDrop onFiles={(f) => setFile(f[0] ?? null)} multiple={false} accept={ACCEPT} maxSize={UPLOAD_MAX_BYTES} title={t("portal.upload.drop")} hint={t("portal.upload.limits")} onReject={(r) => setErrors({ file: r[0]?.reason === "size" ? t("portal.issues.upload.file_too_large") : t("portal.issues.upload.file_type") })} />
        )}
        {errors.file && (
          <p role="alert" className="m-0 -mt-2 text-[12.5px] text-block-ink">
            {errors.file}
          </p>
        )}
        <Textarea label={t("portal.upload.note")} value={note} onChange={setNote} rows={2} optional maxLength={500} />
      </form>
    </Dialog>
  );
}

export function MilestoneDialog({ open, onClose, kind, existing, recordRef, onSubmit }: { open: boolean; onClose: () => void; kind: ExternalUserKind; existing: PortalMilestone[]; recordRef: string; onSubmit: (input: MilestoneInput) => Promise<unknown> }) {
  const t = useT("portals");
  const errorText = useErrorText();
  const label = useMilestoneLabel();
  const next = nextMilestones(kind, existing);
  const allowed = CAPABILITIES[kind].milestone_codes;
  const ordered = [...next, ...allowed.filter((c) => !next.includes(c))].sort((a, b) => (next.includes(a) === next.includes(b) ? MILESTONE_ORDER.indexOf(a) - MILESTONE_ORDER.indexOf(b) : next.includes(a) ? -1 : 1));
  const [code, setCode] = useState<MilestoneCode>(ordered[0]);
  const [at, setAt] = useState<string | null>(new Date().toISOString());
  const [zone, setZone] = useState<string | undefined>(undefined);
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setCode(ordered[0]);
      setAt(new Date().toISOString());
      setLocation(existing.find((m) => m.code === ordered[0])?.location ?? "");
      setNote("");
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open
  }, [open]);
  const correction = existing.some((m) => m.code === code && m.actual_at);
  const submit = async () => {
    const input: MilestoneInput = { code, actual_at: at ?? "", location: location.trim() || null, note: note.trim() || null };
    const issues = milestoneIssues(kind, input, existing);
    if (issues.length) return setErrors(Object.fromEntries(issues.map((i) => [i.field, t(`portal.issues.milestone.${i.code}`)])));
    setBusy(true);
    setErrors({});
    try {
      await onSubmit(input);
      onClose();
    } catch (err) {
      const c = isApiError(err) ? err.code : undefined;
      setErrors({ actual_at: c && ["out_of_order", "time_in_future", "code_not_allowed", "correction_note_required"].includes(c) ? t(`portal.issues.milestone.${c as "out_of_order"}`) : errorText(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("portal.milestone.title", { ref: recordRef })}
      description={t("portal.milestone.body")}
      dismissible={!busy}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            {correction ? t("portal.milestone.correct") : t("portal.milestone.record")}
          </Button>
        </DialogFooter>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Select
          label={t("portal.milestone.which")}
          value={code}
          onChange={(v) => {
            setCode(v as MilestoneCode);
            setLocation(existing.find((m) => m.code === v)?.location ?? location);
          }}
          options={ordered.map((c) => ({ value: c, label: label(c), hint: existing.some((m) => m.code === c && m.actual_at) ? t("portal.milestone.recorded") : undefined, group: next.includes(c) ? t("portal.milestone.next") : t("portal.milestone.corrections") }))}
          required
          error={errors.code}
        />
        <DateTimeInput label={t("portal.milestone.when")} value={at} onChange={setAt} timeZone={zone} onTimeZoneChange={setZone} required error={errors.actual_at} />
        <TextInput label={t("portal.milestone.where")} value={location} onChange={setLocation} optional />
        <Textarea label={correction ? t("portal.milestone.correctionNote") : t("portal.milestone.note")} value={note} onChange={setNote} rows={2} optional={!correction} required={correction} error={errors.note} />
      </form>
    </Dialog>
  );
}
