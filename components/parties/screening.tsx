"use client";

// PTY-10 Screening result — record a sanctions / denied-party check (lists, date, result, note); the rail card
// shows the party's screening state (Not screened · Clear · Screen again after 90 days · Possible match · Match).
import { useMemo } from "react";
import { MultiSelect, useToast } from "@/components/ui";
import { IconShield } from "@/components/ui/icons";
import { DateText, StatusText, type FieldSpec, type FormValues } from "@/components/patterns";
import { usePartyScreenings, usePersonName, useRecordScreening, type ScreeningResult } from "@/lib/api/parties";
import { SCREENING_LISTS, latestScreening, screeningState, today, validateScreening, type ScreeningState } from "@/lib/api/parties/logic";
import { FormDrawer, issuesToErrors, orNull, usePartiesT } from "./shared";

const RESULTS: ScreeningResult[] = ["clear", "potential_match", "match"];
const STATE_TONE: Record<ScreeningState, "ok" | "warn" | "block" | "neutral"> = { never: "neutral", clear: "ok", stale: "warn", potential_match: "warn", match: "block" };

export function ScreeningCard({ partyId, onRecord }: { partyId: string; onRecord?: () => void }) {
  const t = usePartiesT();
  const list = usePartyScreenings(partyId);
  const name = usePersonName();
  const last = latestScreening(list.data ?? []);
  const state = screeningState(list.data ?? []);
  return (
    <section aria-label={t("screening.title")} className="flex flex-col gap-2.5 border-b border-line-soft px-4 py-4 last:border-b-0">
      <h2 className="m-0 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-4">
        <IconShield size={12} aria-hidden="true" />
        {t("screening.title")}
      </h2>
      <StatusText tone={STATE_TONE[state]}>{t(`screening.states.${state}`)}</StatusText>
      {last ? (
        <p className="m-0 text-[12.5px] text-ink-3">
          {t("screening.last", { name: name(last.reviewer_id) ?? last.reviewer_name })} · <DateText value={last.screened_at} />
          <span className="mt-0.5 block text-ink-4">{last.lists.join(", ")}</span>
          {last.note && <span className="mt-0.5 block text-ink-3">“{last.note}”</span>}
        </p>
      ) : (
        <p className="m-0 text-[12.5px] text-ink-4">{t("screening.never")}</p>
      )}
      {onRecord && (
        <button type="button" onClick={onRecord} className="self-start rounded-control text-[12.5px] font-medium text-action hover:underline max-md:min-h-11">
          {t("record.recordScreening")}
        </button>
      )}
    </section>
  );
}

export function ScreeningDialog({ open, partyId, country, onClose }: { open: boolean; partyId: string; country: string; onClose: () => void }) {
  const t = usePartiesT();
  const toast = useToast();
  const record = useRecordScreening(partyId);
  const options = useMemo(() => [...SCREENING_LISTS].map((l) => ({ value: l, label: l })), []);
  const fields = useMemo<FieldSpec[]>(
    () => [
      {
        name: "lists",
        label: t("screening.fields.lists"),
        type: "custom",
        required: true,
        span: 2,
        help: t("screening.fields.listsHelp", { country }),
        render: (p) => <MultiSelect id={p.id} value={p.value ? p.value.split("|") : []} options={options} invalid={p.invalid} disabled={p.disabled} onChange={(v) => p.onChange(v.join("|"))} />,
      },
      { name: "screened_at", label: t("screening.fields.date"), type: "date", required: true },
      { name: "result", label: t("screening.fields.result"), type: "select", required: true, options: RESULTS.map((r) => ({ value: r, label: t(`screening.results.${r}`) })) },
      { name: "note", label: t("screening.fields.note"), type: "textarea", span: 2, maxLength: 1000, help: t("screening.fields.noteHelp") },
      { name: "reference", label: t("screening.fields.reference"), type: "text", span: 2, maxLength: 120 },
    ],
    [t, options, country],
  );
  const initial = useMemo<FormValues>(() => ({ lists: SCREENING_LISTS.slice(0, 4).join("|"), screened_at: today(), result: "clear" }), []);
  const body = (v: FormValues) => ({
    lists: String(v.lists ?? "").split("|").filter(Boolean),
    screened_at: String(v.screened_at ?? ""),
    result: String(v.result ?? "clear") as ScreeningResult,
    note: orNull(v.note),
    reference: orNull(v.reference),
  });
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      screen="PTY-10"
      title={t("screening.recordTitle")}
      description={t("screening.description")}
      fields={fields}
      initial={initial}
      submitLabel={t("screening.submit")}
      check={(v) => issuesToErrors(validateScreening(body(v)), (i) => t(`screening.issues.${i.code}`))}
      onSubmit={async (v) => {
        const b = body(v);
        // Midday UTC for a past date; for today, never later than now (midday UTC is still ahead before 12:00 UTC).
        const at = Math.min(Date.parse(`${b.screened_at}T12:00:00Z`), Date.now());
        await record.mutateAsync({ ...b, screened_at: new Date(at).toISOString() });
        toast(t("screening.saved", { result: t(`screening.results.${b.result}`) }), { tone: b.result === "clear" ? "ok" : "warn" });
      }}
    />
  );
}
