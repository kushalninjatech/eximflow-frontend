"use client";

/**
 * AI twins of the reports screens (plan §6): "Ask in words" turns a question into a report and filters the
 * person can open (never runs anything else), and "Summarise with AI" lists findings with the rows they come
 * from as evidence. Both need the Purser feature; with AI off they disappear and the catalogue and the viewer's
 * own totals are the manual path.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { AiLabel, AiMark, Confidence } from "@/components/ai";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { Textarea } from "@/components/ui/text-input";
import { Skeleton } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { useAiFeature } from "@/lib/api/me";
import {
  defaultViewState,
  reportDefinition,
  reportHref,
  viewStateToSearchParams,
  type ReportAskResult,
  type ReportHighlight,
  type ReportKey,
  type ReportQuery,
} from "@/lib/api/reports";
import { useAskReport, useReportSummary } from "@/lib/api/reports/hooks";
import { useDialogFocus, useReportsT } from "./context";
import type { Tone } from "@/lib/api/core/types";

/** The link that opens a report with an asked-for query. */
export function askHref(
  key: ReportKey,
  query: ReportAskResult["query"],
): string {
  const def = reportDefinition(key);
  if (!def) return reportHref(key);
  const base = defaultViewState(def);
  const sp = viewStateToSearchParams(def, {
    ...base,
    filters: (query.filters ?? {}) as typeof base.filters,
    group_by: query.group_by === undefined ? base.group_by : query.group_by,
    sort: query.sort ?? base.sort,
    q: query.q ?? null,
  });
  const qs = sp.toString();
  return `${reportHref(key)}${qs ? `?${qs}` : ""}`;
}

export function useAskAvailable(): boolean {
  return useAiFeature("purser").enabled;
}

export function AskReportDialog({
  open,
  onClose,
  titleOf,
}: {
  open: boolean;
  onClose: () => void;
  titleOf: (k: ReportKey) => string;
}) {
  const { tl } = useReportsT();
  const focusRef = useDialogFocus<HTMLFormElement>(open);
  const ask = useAskReport();
  const router = useRouter();
  const errorText = useErrorText();
  const [question, setQuestion] = useState("");
  const result = ask.data;
  const aiOff =
    ask.error instanceof ApiError && ask.error.kind === "ai_disabled";
  const submit = () => {
    if (question.trim()) ask.mutate(question.trim());
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className="inline-flex items-center gap-2">
          <AiMark size={16} />
          {tl("ai.ask")}
        </span>
      }
      description={tl("ai.askHelp")}
      footer={
        <>
          <Button onClick={onClose}>{tl("views.cancel")}</Button>
          {result ? (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                router.push(askHref(result.report_key, result.query));
              }}
            >
              {tl("ai.open")}
            </Button>
          ) : (
            <Button
              variant="ai"
              onClick={submit}
              loading={ask.isPending}
              disabled={!question.trim()}
            >
              {tl("ai.askAction")}
            </Button>
          )}
        </>
      }
    >
      <form
        ref={focusRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4 px-5 py-4"
      >
        <Textarea
          label={tl("ai.question")}
          value={question}
          onChange={(v) => {
            setQuestion(v);
            if (ask.data || ask.error) ask.reset();
          }}
          placeholder={tl("ai.askPlaceholder")}
          rows={2}
          maxLength={300}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {ask.isPending && (
          <div className="flex flex-col gap-2 rounded-card border border-hairline p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}
        {ask.error && (
          <p
            role="alert"
            className="m-0 rounded-control border border-warn-line bg-warn-tint px-3 py-2 text-[13px] text-warn-ink"
          >
            {aiOff ? tl("ai.off") : errorText(ask.error)}
          </p>
        )}
        {result && (
          <section
            aria-live="polite"
            className="ring-ai flex flex-col gap-3 rounded-card border border-hairline bg-panel p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <AiLabel>{tl("ai.suggested")}</AiLabel>
              <Confidence value={result.confidence} />
            </div>
            <div>
              <p className="m-0 text-[15px] font-semibold text-ink">
                {titleOf(result.report_key)}
              </p>
              <p className="m-0 mt-1 text-[13px] text-ink-3">
                {tl("ai.readAs", { explanation: result.explanation })}
              </p>
            </div>
            {result.alternatives.length > 0 && (
              <div className="border-t border-hairline pt-3">
                <p className="m-0 mb-1.5 text-[12px] font-medium text-ink-4">
                  {tl("ai.notWhatIMeant")}
                </p>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {result.alternatives.slice(0, 2).map((a) => (
                    <li key={a.report_key}>
                      <Link
                        href={reportHref(a.report_key)}
                        onClick={onClose}
                        className="hit-y text-[13px] text-action hover:underline"
                      >
                        {titleOf(a.report_key)}{" "}
                        <span className="text-ink-4">· {a.explanation}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </form>
    </Dialog>
  );
}

const TONE_DOT: Record<Tone, string> = {
  block: "bg-block",
  warn: "bg-warn",
  ok: "bg-ok",
  info: "bg-action",
  neutral: "bg-ink-5",
};

/** AI findings strip on a report (collapsed until asked for); each finding can highlight its rows. */
export function ReportFindings({
  reportKey,
  query,
  onEvidence,
  activeEvidence,
}: {
  reportKey: ReportKey;
  query: Omit<ReportQuery, "cursor">;
  onEvidence: (h: ReportHighlight | null) => void;
  activeEvidence: ReportHighlight | null;
}) {
  const { tl } = useReportsT();
  const ai = useAiFeature("purser");
  const [open, setOpen] = useState(false);
  const summary = useReportSummary(reportKey, query, open && ai.enabled);
  const errorText = useErrorText();
  if (!ai.enabled) return null;
  if (!open)
    return (
      <div>
        <Button variant="ai" size="sm" onClick={() => setOpen(true)}>
          {tl("ai.summarise")}
        </Button>
      </div>
    );
  return (
    <section
      aria-label={tl("ai.summary")}
      className="ring-ai rounded-card border border-hairline bg-panel px-4 py-3"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <AiLabel>{tl("ai.summary")}</AiLabel>
        <div className="flex items-center gap-3">
          {summary.data && <Confidence value={summary.data.confidence} />}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setOpen(false);
              onEvidence(null);
            }}
          >
            {tl("ai.hide")}
          </Button>
        </div>
      </div>
      {summary.isPending && (
        <div className="flex flex-col gap-2 py-1">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      )}
      {summary.error && (
        <p role="alert" className="m-0 text-[13px] text-ink-3">
          {summary.error instanceof ApiError &&
          summary.error.kind === "ai_disabled"
            ? tl("ai.off")
            : errorText(summary.error)}
        </p>
      )}
      {summary.data && summary.data.highlights.length === 0 && (
        <p className="m-0 text-[13px] text-ink-3">{tl("ai.nothing")}</p>
      )}
      {summary.data && summary.data.highlights.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {summary.data.highlights.map((h, i) => {
            const active = activeEvidence?.text === h.text;
            return (
              <li
                key={i}
                className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative top-[-1px] inline-block size-[7px] shrink-0 rounded-full",
                    TONE_DOT[h.tone],
                  )}
                />
                <span className="min-w-0 flex-1 text-[13.5px] text-ink-2">
                  {h.text}
                </span>
                {h.row_ids.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onEvidence(active ? null : h)}
                    className={cn(
                      "shrink-0 rounded-md px-1.5 text-[12.5px] font-medium hover:underline max-md:min-h-9",
                      active ? "text-ink" : "text-action",
                    )}
                  >
                    {active
                      ? tl("ai.hideEvidence")
                      : tl("ai.evidence", { count: h.row_ids.length })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
