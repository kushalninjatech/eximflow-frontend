"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { Spinner } from "../button";
import { FileDrop, formatBytes } from "../file-drop";
import { useUiT } from "../i18n";
import { IconCheck, IconClose, IconDoc, IconImage, IconRefresh, IconTrash } from "../icons";
import { Select } from "../combobox";

export type DocKind = "commercial_invoice" | "packing_list" | "bill_of_lading" | "certificate_of_origin" | "purchase_order" | "letter_of_credit" | "insurance" | "shipping_bill" | "other";

export const DOC_KINDS: DocKind[] = ["commercial_invoice", "packing_list", "bill_of_lading", "certificate_of_origin", "purchase_order", "letter_of_credit", "insurance", "shipping_bill", "other"];

const PATTERNS: [DocKind, RegExp][] = [
  ["commercial_invoice", /\b(commercial[\s_-]*)?inv(oice)?\b|\bci[\s_-]?\d/i],
  ["packing_list", /\bpacking|\bpl[\s_-]?\d|\bpack[\s_-]?list/i],
  ["bill_of_lading", /\bb\/?l\b|\bbill[\s_-]*of[\s_-]*lading|\bbol\b|\bawb\b|\bseaway/i],
  ["certificate_of_origin", /\bc\.?o\.?o\b|\bcertificate[\s_-]*of[\s_-]*origin|\borigin\b/i],
  ["purchase_order", /\bp\.?o\b|\bpurchase[\s_-]*order/i],
  ["letter_of_credit", /\bl\/?c\b|\bletter[\s_-]*of[\s_-]*credit|\bmt[\s_-]?700/i],
  ["insurance", /\binsurance|\bpolicy\b/i],
  ["shipping_bill", /\bshipping[\s_-]*bill|\bsb[\s_-]?\d|\beei\b|\bexport[\s_-]*declaration/i],
];

/** Guess the document type from its file name (a person confirms; reading by AI happens after upload). */
export function detectDocKind(name: string): DocKind {
  const base = name.replace(/\.[a-z0-9]+$/i, "").replace(/[_.]+/g, " ");
  return PATTERNS.find(([, re]) => re.test(base))?.[0] ?? "other";
}

export type UploadFn = (file: File, onProgress: (pct: number) => void, signal: AbortSignal) => Promise<{ id: string }>;

/** Mock upload: progress in steps, ~1.2 s per MB, fails for files named "*fail*" (to show the error state). */
export const mockUpload: UploadFn = (file, onProgress, signal) =>
  new Promise((resolve, reject) => {
    let pct = 0;
    const step = Math.max(4, Math.min(25, 2_000_000 / Math.max(1, file.size)));
    const id = setInterval(() => {
      pct = Math.min(100, pct + step);
      onProgress(pct);
      if (/fail/i.test(file.name) && pct > 60) {
        clearInterval(id);
        reject(new Error("upload failed"));
      } else if (pct >= 100) {
        clearInterval(id);
        resolve({ id: `upl_${Math.random().toString(36).slice(2, 9)}` });
      }
    }, 120);
    signal.addEventListener("abort", () => {
      clearInterval(id);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

export interface UploadItem {
  key: string;
  file: File;
  kind: DocKind;
  progress: number;
  state: "uploading" | "done" | "error" | "cancelled";
  id?: string;
}

export interface UploaderProps {
  upload?: UploadFn;
  accept?: string;
  maxSize?: number;
  /** Called when a file finishes (with its detected / chosen type). */
  onUploaded?: (item: UploadItem) => void;
  onChange?: (items: UploadItem[]) => void;
  /** Ask for the document type per file. */
  withKind?: boolean;
  className?: string;
}

/** Several files at once with progress, cancel, retry, and document-type detection. */
export function Uploader({ upload = mockUpload, accept = ".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv,.eml", maxSize = 25 * 1024 * 1024, onUploaded, onChange, withKind = true, className }: UploaderProps) {
  const t = useUiT();
  const [items, setItems] = useState<UploadItem[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const locale = getLocaleContext().formatLocale;
  useEffect(() => onChange?.(items), [items, onChange]);
  useEffect(() => {
    const ctrls = controllers.current;
    return () => ctrls.forEach((c) => c.abort());
  }, []);
  const patch = (key: string, p: Partial<UploadItem>) => setItems((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const start = useCallback(
    (item: UploadItem) => {
      const ctrl = new AbortController();
      controllers.current.set(item.key, ctrl);
      upload(item.file, (progress) => patch(item.key, { progress }), ctrl.signal)
        .then((res) => {
          const done = { ...item, id: res.id, progress: 100, state: "done" as const };
          patch(item.key, done);
          onUploaded?.(done);
        })
        .catch((e: Error) => patch(item.key, { state: e.name === "AbortError" ? "cancelled" : "error" }))
        .finally(() => controllers.current.delete(item.key));
    },
    [upload, onUploaded],
  );
  const add = (files: File[]) => {
    const next = files.map((file) => ({ key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 6)}`, file, kind: detectDocKind(file.name), progress: 0, state: "uploading" as const }));
    setItems((list) => [...list, ...next]);
    next.forEach(start);
  };
  const kindOptions = DOC_KINDS.map((k) => ({ value: k, label: t(`upload.kind.${k}`) }));
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <FileDrop onFiles={add} accept={accept} maxSize={maxSize} hint={t("upload.hint", { max: formatBytes(maxSize, locale) })} />
      {items.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t("upload.listLabel")}>
          {items.map((it) => {
            const image = it.file.type.startsWith("image/");
            return (
              <li key={it.key} className="flex items-center gap-3 rounded-card border border-hairline bg-panel px-3 py-2.5">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", it.state === "error" ? "bg-block-tint text-block-ink" : "bg-subtle text-ink-4")}>{image ? <IconImage size={16} /> : <IconDoc size={16} />}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-ink">{it.file.name}</span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-4">{it.state === "uploading" ? `${Math.round(it.progress)}%` : formatBytes(it.file.size, locale)}</span>
                  </div>
                  {it.state === "uploading" && (
                    <div role="progressbar" aria-label={t("upload.progress", { name: it.file.name })} aria-valuenow={Math.round(it.progress)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-action transition-[width] duration-200" style={{ width: `${it.progress}%` }} />
                    </div>
                  )}
                  {it.state === "error" && <div className="mt-0.5 text-[12px] text-block-ink">{t("upload.failed")}</div>}
                  {it.state === "cancelled" && <div className="mt-0.5 text-[12px] text-ink-4">{t("upload.cancelled")}</div>}
                  {it.state === "done" && withKind && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-[12px] text-ink-4">{t("upload.type")}</span>
                      <div className="w-[200px] max-w-full">
                        <Select size="sm" value={it.kind} onChange={(k) => patch(it.key, { kind: k as DocKind })} options={kindOptions} label={t("upload.typeFor", { name: it.file.name })} labelHidden />
                      </div>
                    </div>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  {it.state === "uploading" && (
                    <>
                      <Spinner size={13} className="text-ink-4" />
                      <button type="button" aria-label={t("upload.cancel", { name: it.file.name })} onClick={() => controllers.current.get(it.key)?.abort()} className="flex size-7 items-center justify-center rounded-md text-ink-4 hover:bg-subtle hover:text-ink max-md:size-10">
                        <IconClose size={12} />
                      </button>
                    </>
                  )}
                  {it.state === "done" && <IconCheck size={14} className="text-ok" aria-label={t("upload.done")} />}
                  {(it.state === "error" || it.state === "cancelled") && (
                    <button
                      type="button"
                      aria-label={t("upload.retry", { name: it.file.name })}
                      onClick={() => {
                        const fresh = { ...it, progress: 0, state: "uploading" as const };
                        patch(it.key, fresh);
                        start(fresh);
                      }}
                      className="flex size-7 items-center justify-center rounded-md text-ink-4 hover:bg-subtle hover:text-ink max-md:size-10"
                    >
                      <IconRefresh size={13} />
                    </button>
                  )}
                  {it.state !== "uploading" && (
                    <button type="button" aria-label={t("upload.remove", { name: it.file.name })} onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))} className="flex size-7 items-center justify-center rounded-md text-ink-4 hover:bg-subtle hover:text-block-ink max-md:size-10">
                      <IconTrash size={13} />
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
