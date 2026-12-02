"use client";

// W-14 Bulk edit — change one field on the selected rows; shows progress and which rows couldn't change, and why.
import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { usePatternsT } from "../i18n";

export interface BulkField {
  id: string;
  label: string;
  type: "select" | "text" | "date" | "number";
  options?: { value: string; label: string }[];
  /** Allow clearing the field ("Not stated"). */
  clearable?: boolean;
}

export interface BulkEditDialogProps<Row> {
  open: boolean;
  onClose: () => void;
  rows: Row[];
  fields: BulkField[];
  /** Label of one row in the failure list ("SO-26-0142"). */
  rowLabel: (row: Row) => string;
  /** Save one row. Rejections are collected and shown; the others still change. */
  apply: (row: Row, field: string, value: string | null) => Promise<unknown>;
  /** Plural noun ("orders"). */
  noun: string;
  onDone?: () => void;
}

interface Failure {
  label: string;
  reason: string;
}

export function BulkEditDialog<Row>({ open, onClose, rows, fields, rowLabel, apply, noun, onDone }: BulkEditDialogProps<Row>) {
  const t = usePatternsT();
  const toast = useToast();
  const [fieldId, setFieldId] = useState(fields[0]?.id ?? "");
  const [value, setValue] = useState("");
  const [clear, setClear] = useState(false);
  const [progress, setProgress] = useState<{ done: number; failures: Failure[] } | null>(null);
  const field = fields.find((f) => f.id === fieldId);
  const running = progress !== null && progress.done < rows.length;
  const finished = progress !== null && progress.done === rows.length;

  const run = async () => {
    if (!field) return;
    const v = clear ? null : value;
    setProgress({ done: 0, failures: [] });
    const failures: Failure[] = [];
    let done = 0;
    // Four at a time: fast, without flooding the API (429).
    const queue = [...rows];
    const worker = async () => {
      for (let row = queue.shift(); row !== undefined; row = queue.shift()) {
        try {
          await apply(row, field.id, v);
        } catch (err) {
          failures.push({ label: rowLabel(row), reason: errorMessage(err) });
        }
        done += 1;
        setProgress({ done, failures: [...failures] });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, rows.length) }, worker));
    const changed = rows.length - failures.length;
    if (failures.length === 0) {
      toast(t("bulk.changed", { count: changed, field: field.label }));
      onDone?.();
      onClose();
    }
  };

  const input = "h-9 w-full rounded-control border border-control bg-panel px-3 text-[14px] outline-none focus:border-action disabled:opacity-50 max-md:h-11 pointer-coarse:h-11";

  return (
    <Dialog open={open} onClose={running ? () => undefined : onClose} title={t("bulk.title", { count: rows.length, noun })}>
      <form noValidate
        className="flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (finished) {
            onDone?.();
            onClose();
            return;
          }
          void run();
        }}
      >
        {!progress && (
          <>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">
              {t("bulk.field")}
              <select
                value={fieldId}
                onChange={(e) => {
                  setFieldId(e.target.value);
                  setValue("");
                  setClear(false);
                }}
                className={input}
              >
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            {field && (
              <label className="flex flex-col gap-1.5 text-[13px] font-medium">
                {t("bulk.newValue")}
                {field.type === "select" ? (
                  <select value={value} onChange={(e) => setValue(e.target.value)} disabled={clear} className={input} required={!clear}>
                    <option value="" disabled>
                      {t("bulk.choose")}
                    </option>
                    {field.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type === "date" ? "date" : "text"}
                    inputMode={field.type === "number" ? "decimal" : undefined}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    disabled={clear}
                    required={!clear}
                    className={cn(input, field.type === "number" && "mono")}
                  />
                )}
              </label>
            )}
            {field?.clearable && (
              <label className="flex items-center gap-2 text-[13px] text-ink-3">
                <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} className="accent-action" />
                {t("bulk.clear", { field: field.label })}
              </label>
            )}
            <p className="m-0 rounded-control bg-subtle px-3 py-2 text-[12.5px] text-ink-3">{t("bulk.historyNote")}</p>
          </>
        )}

        {progress && (
          <div className="flex flex-col gap-3" aria-live="polite">
            <div className="flex items-center justify-between text-[13px]">
              <span>{finished ? t("bulk.finished", { changed: rows.length - progress.failures.length, count: rows.length }) : t("bulk.progress", { done: progress.done, count: rows.length })}</span>
              <span className="mono text-ink-4">{Math.round((progress.done / rows.length) * 100)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={progress.done}>
              <div className="h-full rounded-full bg-action transition-[width] duration-200" style={{ width: `${(progress.done / rows.length) * 100}%` }} />
            </div>
            {progress.failures.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-control border border-block-line bg-block-tint p-3">
                <span className="text-[13px] font-medium text-block-ink">{t("bulk.failures", { count: progress.failures.length })}</span>
                <ul className="m-0 flex max-h-40 list-none flex-col gap-1 overflow-auto p-0 text-[12.5px]">
                  {progress.failures.map((f) => (
                    <li key={f.label} className="flex gap-2">
                      <span className="mono shrink-0 text-ink-2">{f.label}</span>
                      <span className="text-ink-3">{f.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          {!progress && (
            <button type="button" onClick={onClose} className="h-9 rounded-control px-3 text-[13px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
              {t("common.cancel")}
            </button>
          )}
          <button type="submit" disabled={running || (!progress && !clear && !value)} className="h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-50 max-md:h-11 pointer-coarse:h-11">
            {finished ? t("common.close") : running ? t("common.saving") : t("bulk.apply", { count: rows.length, noun })}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
