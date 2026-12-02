"use client";

// RCP-01 › Upload statement: one receipt per incoming line; duplicates and debits skipped; issues per line.
import { useState } from "react";
import { Button, Callout, CurrencyPicker, FileDrop, IconFile, formatBytes } from "@/components/ui";
import { useImportStatement, type StatementImportResult } from "@/lib/api/receipts";
import { useErrorText } from "@/lib/i18n/errors";
import { Dialog, Amount, useMoneyT } from "../shared";

export function StatementDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useMoneyT();
  const errorText = useErrorText();
  const [file, setFile] = useState<File | null>(null);
  const [currency, setCurrency] = useState("");
  const [result, setResult] = useState<StatementImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const upload = useImportStatement();
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFile(null);
      setResult(null);
      setError(null);
    }
  }

  async function submit() {
    if (!file) return;
    setError(null);
    try {
      setResult(await upload.mutateAsync({ file, currency: currency || null }));
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={t("statement.title")}
      description={t("statement.description")}
      dismissible={!upload.isPending}
      footer={
        result ? (
          <Button variant="primary" onClick={onClose}>
            {t("common.done")}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={submit} disabled={!file} loading={upload.isPending}>
              {t("statement.upload")}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3" aria-live="polite">
          <Callout tone={result.created.length ? "ok" : "info"} title={t("statement.result", { created: result.created.length, duplicates: result.skipped_duplicates })}>
            {t("statement.resultMeta", { format: result.format.toUpperCase(), debits: result.skipped_debits })}
          </Callout>
          {result.created.length > 0 && (
            <ul className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-card border border-line-soft p-0">
              {result.created.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                  <span className="min-w-0 truncate">{p.remitter_text ?? p.bank_reference}</span>
                  <Amount amount={p.amount} currency={p.currency} />
                </li>
              ))}
            </ul>
          )}
          {result.issues.length > 0 && (
            <div>
              <h3 className="eyebrow m-0 mb-1.5">{t("statement.issues", { count: result.issues.length })}</h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px]">
                {result.issues.map((i) => (
                  <li key={`${i.line_no}-${i.code}`} className="flex gap-2">
                    <span className="mono shrink-0 text-ink-4">{t("statement.line", { n: i.line_no })}</span>
                    <span className="text-warn-ink">{i.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {error && <Callout tone="block">{error}</Callout>}
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-card border border-line-soft bg-subtle p-3">
              <span className="flex min-w-0 items-center gap-2 text-[13px]">
                <IconFile size={16} />
                <span className="truncate font-medium">{file.name}</span>
                <span className="text-ink-4">{formatBytes(file.size)}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => setFile(null)}>
                {t("statement.change")}
              </Button>
            </div>
          ) : (
            <FileDrop accept=".csv,.txt,.sta,.mt940,text/csv,text/plain" maxSize={5 * 1024 * 1024} onFiles={(f) => setFile(f[0] ?? null)} title={t("statement.drop")} hint={t("statement.formats")} />
          )}
          <CurrencyPicker label={t("statement.currency")} optional value={currency} onChange={setCurrency} hint={t("statement.currencyHint")} />
        </div>
      )}
    </Dialog>
  );
}
