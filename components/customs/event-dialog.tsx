"use client";

// CUS-05 LEO and EGM (declaration events): what customs and the carrier did — India's LEO (cleared) and EGM
// (exited), out of charge on imports, release / exit / amendment on other packs. Only the kinds that still apply.
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Callout, DateInput, Select, TextInput, Textarea, useToast } from "@/components/ui";
import { availableEvents, eventRefusal, progress, useAddDeclarationEvent, useDeclarationType, type Declaration } from "@/lib/api/customs";
import { cn } from "@/lib/cn";
import { PaddedDialog, errorCode, useToday } from "./shared";

const STEPS = ["filed", "cleared", "exited"] as const;

export function DeclarationProgress({ declaration: d }: { declaration: Pick<Declaration, "status" | "cleared_on" | "exited_on" | "trade_direction"> }) {
  const t = useT("customs");
  const step = progress(d).step;
  const steps = d.trade_direction === "import" ? (["filed", "cleared"] as const) : STEPS;
  const at = (steps as readonly string[]).indexOf(step);
  return (
    <ol className="m-0 flex list-none items-center gap-1.5 p-0" aria-label={t("events.progress")}>
      {steps.map((s, i) => {
        const done = at >= i;
        return (
          <li key={s} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true" className={cn("h-px w-5", done ? "bg-ok" : "bg-line")} />}
            <span className={cn("inline-flex items-center gap-1.5 text-[12.5px]", done ? "font-medium text-ok-ink" : "text-ink-4")} aria-current={at === i ? "step" : undefined}>
              <span aria-hidden="true" className={cn("size-2 rounded-full", done ? "bg-ok" : "border border-ink-6")} />
              {t(`step.${s}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function DeclarationEventDialog({ open, onClose, declaration: d }: { open: boolean; onClose: () => void; declaration: Declaration }) {
  const t = useT("customs");
  const errorText = useErrorText();
  const toast = useToast();
  const today = useToday();
  const type = useDeclarationType(d.country, d.type_code);
  const kinds = availableEvents(d, type.data?.events ?? []);
  const [kindCode, setKindCode] = useState<string>("");
  const kind = kinds.find((k) => k.code === (kindCode || kinds[0]?.code)) ?? null;
  const [date, setDate] = useState<string | null>(today);
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const add = useAddDeclarationEvent(d.id);

  const refusal = kind && date ? eventRefusal(d, kind, { date, ref: ref.trim() || null }, today) : null;
  const refusalText = refusal ? t(`guards.${refusal}`, { label: kind?.ref_label ?? t("events.ref") }) : null;

  const save = async () => {
    setAttempted(true);
    setServerError(null);
    if (!kind || !date || refusal) return;
    try {
      await add.mutateAsync({ kind: kind.code, date, ref: ref.trim() || null, note: note.trim() || null, effect: kind.effect });
      toast(t("events.recorded", { name: kind.name }), { tone: "ok" });
      setRef("");
      setNote("");
      setAttempted(false);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      setServerError(code && `guards.${code}` in FLAT ? t(`guards.${code as Guard}`, { label: kind.ref_label ?? t("events.ref") }) : errorText(err));
    }
  };

  return (
    <PaddedDialog
      open={open}
      onClose={onClose}
      size="md"
      title={t("events.title")}
      description={`${d.type_name} ${d.number ?? ""}`.trim()}
      dismissible={!add.isPending}
      footer={
        kinds.length > 0 ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={add.isPending}>
              {t("form.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={add.isPending}>
              {kind ? t("events.saveKind", { name: kind.name }) : t("events.save")}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            {t("form.close")}
          </Button>
        )
      }
    >
      <div
        className="flex flex-col gap-4"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
        }}
      >
        <DeclarationProgress declaration={d} />
        {type.isLoading ? null : kinds.length === 0 ? (
          <Callout tone="info">{d.status === "draft" ? t("events.none") : t("events.allDone")}</Callout>
        ) : (
          <>
            <Select label={t("events.kind")} value={kind?.code ?? ""} onChange={setKindCode} options={kinds.map((k) => ({ value: k.code, label: k.name, hint: t(`effect.${k.effect}`) }))} />
            <div className="grid gap-4 md:grid-cols-2">
              <DateInput label={t("events.date")} value={date} onChange={setDate} required max={today} error={attempted && !date ? t("events.dateRequired") : undefined} />
              {kind && (
                <TextInput
                  label={kind.ref_label ?? t("events.ref")}
                  value={ref}
                  onChange={setRef}
                  required={kind.ref_required}
                  optional={!kind.ref_required}
                  className="mono"
                  autoComplete="off"
                />
              )}
            </div>
            <Textarea label={t("events.note")} value={note} onChange={setNote} rows={2} maxLength={500} optional />
            {attempted && refusalText && <Callout tone="block">{refusalText}</Callout>}
            {serverError && <Callout tone="block">{serverError}</Callout>}
            {kind?.effect === "cleared" && d.trade_direction === "export" && <p className="m-0 text-[12.5px] text-ink-4">{t("events.clearedHint")}</p>}
          </>
        )}
      </div>
    </PaddedDialog>
  );
}

type Guard = "declaration_cancelled" | "declaration_cleared" | "declaration_not_filed" | "already_cleared" | "not_cleared" | "already_exited" | "event_kind_unknown" | "event_ref_required" | "event_before_declaration" | "event_before_clearance" | "event_in_future" | "shipment_closed";
const FLAT: Record<string, 1> = Object.fromEntries(
  (["declaration_cancelled", "declaration_cleared", "declaration_not_filed", "already_cleared", "not_cleared", "already_exited", "event_kind_unknown", "event_ref_required", "event_before_declaration", "event_before_clearance", "event_in_future", "shipment_closed"] as Guard[]).map((g) => [`guards.${g}`, 1]),
);
