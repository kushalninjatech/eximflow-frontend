"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUiT } from "./i18n";
import { IconUpload } from "./icons";

export interface FileDropProps {
  onFiles: (files: File[]) => void;
  /** MIME types / extensions, like the `accept` attribute (".pdf,image/*"). */
  accept?: string;
  multiple?: boolean;
  /** Max size per file in bytes; larger files are rejected with a message. */
  maxSize?: number;
  disabled?: boolean;
  title?: ReactNode;
  hint?: ReactNode;
  compact?: boolean;
  className?: string;
  /** Called with the rejected files and the reason. */
  onReject?: (rejected: { file: File; reason: "type" | "size" }[]) => void;
}

/** Does `file` match an accept string (".pdf,image/*,application/json")? */
export function acceptsFile(file: Pick<File, "name" | "type">, accept?: string): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

export function formatBytes(n: number, locale = "en"): string {
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: i ? 1 : 0 }).format(v)} ${units[i]}`;
}

/** Drop zone + file button (keyboard: Enter/Space opens the picker). Paste works when focused. */
export function FileDrop({ onFiles, accept, multiple = true, maxSize, disabled, title, hint, compact, className, onReject }: FileDropProps) {
  const t = useUiT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const take = (list: FileList | File[] | null) => {
    if (!list || disabled) return;
    const files = Array.from(list).slice(0, multiple ? undefined : 1);
    const rejected: { file: File; reason: "type" | "size" }[] = [];
    const ok = files.filter((f) => {
      if (!acceptsFile(f, accept)) return rejected.push({ file: f, reason: "type" }) && false;
      if (maxSize && f.size > maxSize) return rejected.push({ file: f, reason: "size" }) && false;
      return true;
    });
    setMessage(rejected.length ? [t("files.rejected", { count: rejected.length, names: rejected.map((r) => r.file.name).join(", ") }), maxSize ? t("files.maxSize", { max: formatBytes(maxSize) }) : ""].join(" ").trim() : null);
    if (rejected.length) onReject?.(rejected);
    if (ok.length) onFiles(ok);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files);
  };
  return (
    <div className={className}>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        onPaste={(e) => take(e.clipboardData.files)}
        className={cn(
          "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed text-center transition-colors focus-within:border-action focus-within:ring-3 focus-within:ring-action/15",
          compact ? "flex-row px-4 py-3" : "px-6 py-8",
          over ? "border-action bg-action-tint" : "border-ink-6 bg-subtle hover:border-ink-5 hover:bg-panel",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <span className={cn("flex items-center justify-center rounded-full bg-panel text-ink-4 shadow-raise ring-1 ring-line transition-transform group-hover:-translate-y-0.5", compact ? "size-8" : "size-10")}>
          <IconUpload size={compact ? 15 : 17} />
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-[13.5px] font-medium text-ink">
            {title ?? (
              <>
                {t("files.drop")} <span className="text-action">{t("files.browse")}</span>
              </>
            )}
          </span>
          {hint && <span className="text-[12.5px] text-ink-4">{hint}</span>}
        </span>
        <input ref={input} id={id} type="file" className="sr-only" accept={accept} multiple={multiple} disabled={disabled} onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
      </label>
      {message && (
        <p role="alert" className="m-0 mt-1.5 text-[12.5px] text-block-ink">
          {message}
        </p>
      )}
    </div>
  );
}
