"use client";

// PRD-03f Certificates and SDS (P1)
import { useMemo, useState } from "react";
import { DateText } from "@/components/patterns";
import { Button, DateInput, Dialog, FileDrop, IconFile, IconPlus, Pill, Select, Skeleton, useToast } from "@/components/ui";
import { ACCEPTED_TYPES, MAX_FILE_BYTES, uploadForm, useFiles, useUploadFile, type FileItem } from "@/lib/api/files";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import type { ProductDetail } from "@/lib/api/products";
import { Section, useApiErrorText, useLooseT, useToday } from "../shared";
import type { Tone } from "@/lib/api/core/types";

export const CERT_KINDS = ["sds", "halal", "kosher", "gmp", "reach", "iso", "organic", "coa", "other"] as const;
export type CertKind = (typeof CERT_KINDS)[number];

/**
 * FileLinkRead has no expiry yet (API_PLAN: /files + an expiry field). Until it does, the label carries the kind and
 * the expiry: "Halal · expires 2027-03-31". This reads it back.
 */
export function parseCertLabel(label: string | null | undefined, names: Partial<Record<CertKind, string>> = {}): { kind: CertKind | null; expires: string | null } {
  if (!label) return { kind: null, expires: null };
  const [head] = label.split("·").map((s) => s.trim());
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  // The label carries the kind as written when uploaded: its code ("SDS") or its name in the viewer's language.
  const kind = CERT_KINDS.find((k) => key(head) === k || (names[k] && key(head) === key(names[k]!)));
  const m = /expires (\d{4}-\d{2}-\d{2})/i.exec(label);
  return { kind: kind ?? null, expires: m ? m[1] : null };
}

const dayText = (d: string) => formatDate(`${d}T00:00:00Z`, { day: "numeric", month: "short", year: "numeric" }, "UTC");

export function certLabel(kindLabel: string, expires: string | null): string {
  return expires ? `${kindLabel} · expires ${expires}` : kindLabel;
}

/** ≤ 60 days to expiry warns, past expiry blocks. */
export function certTone(expires: string | null, today: string): { tone: Tone; days: number | null } {
  if (!expires) return { tone: "neutral", days: null };
  const days = Math.round((Date.parse(`${expires}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { tone: days < 0 ? "block" : days <= 60 ? "warn" : "ok", days };
}

export function CertificatesTab({ product: p, readOnly }: { product: ProductDetail; readOnly: boolean }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const today = useToday();
  const files = useFiles({ type: "product", id: p.id });
  const [adding, setAdding] = useState(false);
  const kindNames = useMemo(() => Object.fromEntries(CERT_KINDS.map((k) => [k, lt(`certs.kinds.${k}`)])) as Record<CertKind, string>, [lt]);
  const certs = useMemo(
    () =>
      (files.items as FileItem[])
        .map((f) => ({ f, ...parseCertLabel(f.label, kindNames) }))
        .filter((x) => x.kind)
        .sort((a, b) => (a.expires ?? "9999").localeCompare(b.expires ?? "9999")),
    [files.items, kindNames],
  );

  return (
    <Section
      id="prd-certificates"
      title={t("certs.title")}
      description={t("certs.subtitle")}
      actions={
        !readOnly ? (
          <Button size="sm" variant="secondary" icon={<IconPlus size={14} />} onClick={() => setAdding(true)}>
            {t("certs.add")}
          </Button>
        ) : undefined
      }
    >
      {files.query.isLoading ? (
        <div className="flex flex-col gap-2 p-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : certs.length === 0 ? (
        <div className="flex flex-col items-start gap-2 px-5 py-8">
          <IconFile size={20} className="text-ink-4" />
          <p className="m-0 text-[14px] font-medium text-ink">{t("certs.emptyTitle")}</p>
          <p className="m-0 max-w-prose text-[13px] text-ink-4">{t("certs.emptyBody")}</p>
        </div>
      ) : (
        <ul className="m-0 list-none divide-y divide-line-soft p-0">
          {certs.map(({ f, kind, expires }) => {
            const s = certTone(expires, today);
            return (
              <li key={f.link_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">
                    <IconFile size={16} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[13.5px] font-medium text-ink">{lt(`certs.kinds.${kind}`)}</span>
                    <span className="truncate text-[12px] text-ink-4">
                      {f.original_filename} · <DateText value={f.linked_at} />
                    </span>
                  </span>
                </span>
                {expires ? (
                  <Pill tone={s.tone}>{s.days! < 0 ? t("certs.expired", { date: dayText(expires) }) : t("certs.expires", { date: dayText(expires), days: s.days! })}</Pill>
                ) : (
                  <Pill>{t("certs.noExpiry")}</Pill>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {adding && <AddCertificateDialog product={p} onClose={() => setAdding(false)} />}
    </Section>
  );
}

function AddCertificateDialog({ product: p, onClose }: { product: ProductDetail; onClose: () => void }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const toast = useToast();
  const errorText = useApiErrorText("products");
  const upload = useUploadFile();
  const [kind, setKind] = useState<CertKind>("sds");
  const [expires, setExpires] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("certs.addTitle")}
      description={t("certs.addHint")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={upload.isPending}
            onClick={async () => {
              setSubmitted(true);
              setError(null);
              if (!file) return;
              try {
                await upload.mutateAsync({ form: uploadForm({ type: "product", id: p.id }, file, certLabel(lt(`certs.kinds.${kind}`), expires || null)) } as never);
                toast(t("certs.added"), { tone: "ok" });
                onClose();
              } catch (err) {
                setError(errorText(err));
              }
            }}
          >
            {t("certs.upload")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <Select label={t("certs.kind")} value={kind} onChange={(v) => setKind(v as CertKind)} options={CERT_KINDS.map((k) => ({ value: k, label: lt(`certs.kinds.${k}`) }))} />
        <DateInput label={t("certs.expiry")} value={expires} onChange={(v) => setExpires(v ?? "")} optional />
        <FileDrop onFiles={(fs) => setFile(fs[0] ?? null)} accept={ACCEPTED_TYPES.join(",")} multiple={false} maxSize={MAX_FILE_BYTES} title={file ? file.name : t("certs.drop")} hint={t("certs.dropHint")} compact />
        {submitted && !file && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {t("certs.fileRequired")}
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
