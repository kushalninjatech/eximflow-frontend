"use client";

// PAY-01 › Payment settings: reminder ladder on/off and spacing, auto-matching threshold, bank-charge tolerance.
import { useState } from "react";
import { Button, Callout, MoneyInput, NumberInput, PercentInput, Skeleton, Switch } from "@/components/ui";
import { usePaymentSettings, useUpdatePaymentSettings } from "@/lib/api/payments";
import * as D from "@/lib/api/payments/decimal";
import { useErrorText } from "@/lib/i18n/errors";
import { Dialog, useMoneyT, useWorkspaceDay } from "./shared";

export function PaymentSettingsDialog({ open, onClose, focus = "reminders" }: { open: boolean; onClose: () => void; focus?: "reminders" | "matching" }) {
  const t = useMoneyT();
  const settings = usePaymentSettings();
  const update = useUpdatePaymentSettings();
  const errorText = useErrorText();
  const { baseCurrency } = useWorkspaceDay();
  const s = settings.data;
  const [form, setForm] = useState<{ enabled: boolean; gap: string; confidence: string; maxAmount: string; maxCurrency: string; tolerance: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setForm(null);
  }
  if (open && s && !form) {
    setForm({
      enabled: s.reminders_enabled,
      gap: String(s.reminder_min_gap_days),
      confidence: D.round(D.mul(s.auto_apply_min_confidence, "100"), 1),
      maxAmount: s.auto_apply_max_amount ?? "",
      maxCurrency: s.auto_apply_currency ?? baseCurrency,
      tolerance: s.charges_tolerance_pct,
    });
  }

  async function save() {
    if (!form || !s) return;
    setError(null);
    try {
      await update.mutateAsync({
        version: s.version,
        body: {
          reminders_enabled: form.enabled,
          reminder_min_gap_days: Number(form.gap) || 7,
          auto_apply_min_confidence: D.div(form.confidence || "0", "100", 4),
          auto_apply_max_amount: form.maxAmount || null,
          auto_apply_currency: form.maxAmount ? form.maxCurrency : null,
          charges_tolerance_pct: form.tolerance || "0",
        },
      });
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={t("settings.title")}
      description={t("settings.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={save} loading={update.isPending} disabled={!form}>
            {t("settings.save")}
          </Button>
        </>
      }
    >
      {!form ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="flex flex-col gap-5">
          <section className={focus === "reminders" ? "order-first" : "order-last"}>
            <h3 className="eyebrow m-0 mb-2">{t("settings.reminders")}</h3>
            <div className="flex flex-col gap-3">
              <Switch checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} label={t("settings.remindersEnabled")} description={t("settings.remindersEnabledHint")} />
              <NumberInput label={t("settings.minGap")} value={form.gap} onChange={(v) => setForm({ ...form, gap: v })} min="1" max="60" hint={t("settings.minGapHint")} />
            </div>
          </section>
          <section>
            <h3 className="eyebrow m-0 mb-2">{t("settings.matching")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <PercentInput label={t("settings.confidence")} value={form.confidence} onChange={(v) => setForm({ ...form, confidence: v })} hint={t("settings.confidenceHint")} />
              <PercentInput label={t("settings.tolerance")} value={form.tolerance} onChange={(v) => setForm({ ...form, tolerance: v })} hint={t("settings.toleranceHint")} />
              <MoneyInput
                className="sm:col-span-2"
                label={t("settings.maxAmount")}
                optional
                value={{ amount: form.maxAmount, currency: form.maxCurrency }}
                onChange={(m) => setForm({ ...form, maxAmount: m.amount, maxCurrency: m.currency })}
                hint={t("settings.maxAmountHint")}
              />
            </div>
          </section>
          {error && <Callout tone="block">{error}</Callout>}
        </div>
      )}
    </Dialog>
  );
}
