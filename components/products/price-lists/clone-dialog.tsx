"use client";

// PRL-04 Clone price list
import { useMemo, useState } from "react";
import { Button, Checkbox, CurrencyPicker, DateInput, Dialog, NumberInput, Select, TextInput, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { checkClone, type PriceListDetail, type RoundingMode } from "./bulk-model";
import { useClonePriceList } from "@/lib/api/price-lists/hooks";
import { issuesByField, useApiErrorText, useIssueText, useLooseT } from "../shared";

export function CloneDialog({ detail: d, onClose, onDone }: { detail: PriceListDetail; onClose: () => void; onDone: (id: string) => void }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const issueText = useIssueText("products");
  const errorText = useApiErrorText("products");
  const toast = useToast();
  const clone = useClonePriceList(d.id);
  const [f, setF] = useState({ name: t("clone.defaultName", { name: d.name }), currency: d.currency, exchange_rate: "", mode: "half_up" as RoundingMode, step: "0.01", valid_from: "", valid_to: "", copy: true });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = checkClone(d.currency, { name: f.name, currency: f.currency, exchange_rate: f.exchange_rate || null, valid_from: f.valid_from || null, valid_to: f.valid_to || null });
  const errs = issuesByField(issues, issueText);
  const show = (k: string) => (submitted || k === "exchange_rate" ? errs[k] : undefined);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const skipped = useMemo(() => d.lines.filter((l) => l.product_archived).length, [d.lines]);
  const converting = f.currency !== d.currency;

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("clone.title", { name: d.name })}
      description={t("clone.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={clone.isPending}
            onClick={async () => {
              setSubmitted(true);
              setError(null);
              if (issues.length) return;
              try {
                const created = await clone.mutateAsync({
                  name: f.name.trim(),
                  currency: converting ? f.currency : null,
                  exchange_rate: converting ? f.exchange_rate : null,
                  rounding: { mode: f.mode, step: f.step || null },
                  valid_from: f.valid_from || null,
                  valid_to: f.valid_to || null,
                  copy_buyers: f.copy,
                });
                toast(t("clone.done", { ref: created.ref }), { tone: "ok" });
                onClose();
                onDone(created.id);
              } catch (err) {
                setError(errorText(err));
              }
            }}
          >
            {t("clone.confirm")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <TextInput label={t("clone.name")} required value={f.name} onChange={(v) => set("name", v)} error={show("name")} autoFocus className="sm:col-span-2" />
        <CurrencyPicker label={t("clone.currency")} value={f.currency} onChange={(v) => set("currency", v || d.currency)} />
        <NumberInput
          label={t("clone.rate", { from: d.currency, to: f.currency })}
          value={f.exchange_rate}
          onChange={(v) => set("exchange_rate", v)}
          scale={8}
          min="0"
          disabled={!converting}
          hint={converting ? t("clone.rateHint", { from: d.currency, to: f.currency }) : t("clone.sameCurrency")}
          error={f.exchange_rate || submitted ? show("exchange_rate") : undefined}
        />
        <Select label={t("bulk.rounding")} value={f.mode} onChange={(v) => set("mode", v as RoundingMode)} options={(["half_up", "up", "down"] as const).map((m) => ({ value: m, label: lt(`bulk.modes.${m}`) }))} />
        <Select label={t("bulk.step")} value={f.step} onChange={(v) => set("step", v)} options={["", "0.01", "0.05", "1", "10"].map((s) => ({ value: s, label: s || t("bulk.noStep") }))} />
        <DateInput label={t("pl.validFrom")} value={f.valid_from} onChange={(v) => set("valid_from", v ?? "")} optional />
        <DateInput label={t("pl.validTo")} value={f.valid_to} onChange={(v) => set("valid_to", v ?? "")} error={show("valid_to")} optional />
        <div className="sm:col-span-2">
          <Checkbox checked={f.copy} onChange={(v) => set("copy", v)} label={t("clone.copyBuyers")} description={t("clone.copyHint")} />
        </div>
        <p className="col-span-full m-0 rounded-control bg-subtle px-3 py-2 text-[12.5px] text-ink-3">
          {t("clone.result", { count: d.line_count - skipped })}
          {skipped > 0 && <span className="ms-1 text-warn-ink">{t("clone.skipped", { count: skipped })}</span>}
        </p>
        {error && (
          <p role="alert" className="col-span-full m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
