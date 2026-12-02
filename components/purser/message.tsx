"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { liveStepLabel, type ContentSegment, type DraftView, type LiveAnswer, type MessageView, type ToolCall, type ToolStatus } from "@/lib/api/purser";
import { AiMark } from "@/components/ai";
import { PURSER_TOOLS, type PurserTool } from "@/lib/api/ai-admin/logic";
import { Tooltip } from "@/components/ui";
import { IconAlert, IconArrowRight, IconCheck, IconChevronDown, IconCopy, IconInfo, IconLock, IconOutside } from "@/components/ui/icons";
import { CitationChip } from "./citation-chip";

/* ------------------------------------------------------------------ text */

type Block = { kind: "p" | "li" | "oli"; parts: ContentSegment[] };

/**
 * Light structure for answers: blank lines split paragraphs, "- " / "• " lines are bullets, "1. " lines are a
 * numbered list. Record chips stay inline wherever they fall. No HTML from the model is ever rendered.
 */
export function toBlocks(segments: readonly ContentSegment[]): Block[] {
  const lines: ContentSegment[][] = [[]];
  for (const s of segments) {
    if (s.kind !== "text") {
      lines.at(-1)!.push(s);
      continue;
    }
    s.text.split("\n").forEach((piece, i) => {
      if (i > 0) lines.push([]);
      if (piece) lines.at(-1)!.push({ kind: "text", text: piece });
    });
  }
  const blocks: Block[] = [];
  for (const line of lines) {
    const first = line[0];
    const lead = first?.kind === "text" ? first.text : "";
    if (!line.length || (line.length === 1 && !lead.trim())) {
      blocks.push({ kind: "p", parts: [] });
      continue;
    }
    const bullet = /^\s*[-•*]\s+/.exec(lead);
    const numbered = /^\s*\d+[.)]\s+/.exec(lead);
    const marker = bullet ?? numbered;
    const parts = marker ? [{ kind: "text" as const, text: lead.slice(marker[0].length) }, ...line.slice(1)] : line;
    const kind: Block["kind"] = bullet ? "li" : numbered ? "oli" : "p";
    const last = blocks.at(-1);
    if (kind === "p" && last?.kind === "p" && last.parts.length) last.parts.push({ kind: "text", text: "\n" }, ...parts);
    else blocks.push({ kind, parts });
  }
  return blocks.filter((b) => b.parts.length);
}

function Parts({ parts }: { parts: ContentSegment[] }) {
  const t = useT("purser");
  return (
    <>
      {parts.map((s, i) =>
        s.kind === "text" ? (
          <span key={i}>{s.text}</span>
        ) : s.kind === "citation" ? (
          <CitationChip key={i} type={s.type} label={s.label} href={s.href} />
        ) : (
          <Tooltip key={i} content={t("answer.unverified")}>
            <span tabIndex={0} className="rounded-[4px] px-0.5 text-ink-4 underline decoration-dotted underline-offset-4">
              {t("answer.unverifiedShort")}
            </span>
          </Tooltip>
        ),
      )}
    </>
  );
}

/** An answer's text with record chips in place of the citation markers. */
export function Segments({ segments }: { segments: ContentSegment[] }) {
  const blocks = toBlocks(segments);
  const groups: { list: "ul" | "ol" | null; items: Block[] }[] = [];
  for (const b of blocks) {
    const list = b.kind === "li" ? "ul" : b.kind === "oli" ? "ol" : null;
    const last = groups.at(-1);
    if (list && last?.list === list) last.items.push(b);
    else groups.push({ list, items: [b] });
  }
  return (
    <div dir="auto" className="flex flex-col gap-3 break-words text-[14.5px] leading-[24px] text-ink compact:text-[14px] compact:leading-[22px]">
      {groups.map((g, i) =>
        g.list ? (
          <g.list key={i} className={cn("m-0 flex flex-col gap-1.5 ps-5", g.list === "ul" ? "list-disc marker:text-ink-5" : "list-decimal marker:text-ink-4")}>
            {g.items.map((b, j) => (
              <li key={j} className="ps-1">
                <Parts parts={b.parts} />
              </li>
            ))}
          </g.list>
        ) : (
          <p key={i} className="m-0 whitespace-pre-wrap">
            <Parts parts={g.items[0].parts} />
          </p>
        ),
      )}
    </div>
  );
}

export function segmentsText(segments: readonly ContentSegment[]): string {
  return segments
    .map((s) => (s.kind === "citation" ? s.label : s.text))
    .join("")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ tools */

const QUIET: readonly ToolStatus[] = ["denied", "blocked_untrusted", "not_available", "error"];

function toolNoteKey(status: ToolStatus) {
  if (status === "denied") return "answer.toolDenied" as const;
  if (status === "blocked_untrusted") return "answer.toolBlocked" as const;
  if (status === "not_available") return "answer.toolNotAvailable" as const;
  return "answer.toolFailed" as const;
}

function toolLabel(t: ReturnType<typeof useT<"purser">>, name: string): string {
  return (PURSER_TOOLS as readonly string[]).includes(name) ? t(`tools.${name as PurserTool}`) : name.replace(/_/g, " ");
}

/** "Checked 3 sources" disclosure: what Purser looked at, and anything it couldn't use (said quietly). */
export function ToolLine({ tools }: { tools: ToolCall[] }) {
  const t = useT("purser");
  const [open, setOpen] = useState(false);
  if (!tools.length) return null;
  const refused = tools.filter((x) => QUIET.includes(x.status));
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex min-h-7 items-center gap-1.5 rounded-control px-1.5 -ms-1.5 text-[12px] text-ink-4 transition-colors hover:bg-hover hover:text-ink-2 max-md:min-h-11 pointer-coarse:min-h-11"
      >
        <IconChevronDown size={12} className={cn("transition-transform duration-200", !open && "-rotate-90 rtl:rotate-90")} />
        {t("answer.steps", { count: tools.length })}
        {refused.length > 0 && <span className="text-warn-ink">· {t("answer.stepsRefused", { count: refused.length })}</span>}
      </button>
      {open && (
        <ul className="m-0 mt-1 flex list-none flex-col gap-1 border-s border-line ps-3 motion-safe:animate-fade">
          {tools.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-ink-3">
              {QUIET.includes(x.status) ? <IconLock size={12} className="text-ink-5" /> : <IconCheck size={12} className="text-ok-ink" />}
              <span>{toolLabel(t, x.name)}</span>
              {x.records.length > 0 && <span className="text-ink-4">· {t("answer.records", { count: x.records.length })}</span>}
              {QUIET.includes(x.status) && <span className="rounded-chip bg-subtle px-1.5 py-px text-[11.5px] text-ink-4">{t(toolNoteKey(x.status))}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ drafts */

export function DraftCard({ draft, stacked }: { draft: DraftView; stacked?: boolean }) {
  const t = useT("purser");
  return (
    <div className={cn("flex flex-wrap items-center gap-3 rounded-card border border-line bg-panel px-3.5 py-3 shadow-raise", draft.failed && "bg-subtle shadow-none", stacked && "flex-col items-stretch")}>
      {!stacked && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">
          <AiMark size={14} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-4">{t(`drafts.kind.${draft.kind}`)}</span>
          <span className={cn("inline-flex items-center gap-1 text-[12px]", draft.failed ? "text-ink-4" : "text-warn-ink")}>
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", draft.failed ? "bg-ink-5" : "bg-warn")} />
            {draft.failed ? t("drafts.notDrafted") : draft.opens === "form" ? t("drafts.readyToEdit") : t("drafts.waiting")}
          </span>
        </div>
        <p className="m-0 mt-0.5 line-clamp-2 text-[13.5px] font-medium text-ink">{draft.summary || t(`drafts.kind.${draft.kind}`)}</p>
      </div>
      {!draft.failed && (
        <Link
          href={draft.href}
          className={cn("press inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-control border border-line bg-panel px-3 text-[12.5px] font-medium text-ink hover:border-ink-6 hover:bg-subtle hover:text-ink max-md:h-11 pointer-coarse:h-11 max-md:w-full", stacked && "w-full")}
        >
          {draft.opens === "form" ? t("drafts.openForm") : t("drafts.openApproval")}
          <IconArrowRight size={13} className="rtl:-scale-x-100" />
        </Link>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ messages */

export function UserMessage({ message, pending }: { message: Pick<MessageView, "segments" | "createdAt">; pending?: boolean }) {
  return (
    <div className="flex justify-end motion-safe:animate-up">
      <div className={cn("max-w-[85%] rounded-[16px] rounded-ee-[6px] bg-subtle px-4 py-2.5 text-[14.5px] leading-[22px] text-ink compact:text-[14px]", pending && "text-ink-2")}>
        <p dir="auto" className="m-0 whitespace-pre-wrap break-words">
          {segmentsText(message.segments)}
        </p>
      </div>
    </div>
  );
}

function AnswerHead({ at, live }: { at?: string; live?: boolean }) {
  const t = useT("purser");
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <AiMark size={18} />
      <span className="text-[13px] font-semibold text-ink">{t("page.title")}</span>
      {at && !live && <time className="text-[12px] text-ink-4 tabular-nums">{formatTime(at)}</time>}
    </div>
  );
}

function Note({ tone, icon, children }: { tone: "neutral" | "warn"; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className={cn("m-0 mt-3 flex items-start gap-2 rounded-control px-3 py-2 text-[12.5px] leading-[18px]", tone === "warn" ? "bg-warn-tint text-warn-ink" : "bg-subtle text-ink-3")}>
      <span className="mt-px shrink-0">{icon}</span>
      <span>{children}</span>
    </p>
  );
}

export function SourcesRow({ citations }: { citations: MessageView["citations"] }) {
  const t = useT("purser");
  const unique = dedupe(citations);
  if (!unique.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <span className="me-1 text-[12px] text-ink-4">{t("answer.sources")}</span>
      {unique.map((c) => (
        <CitationChip key={`${c.type}:${c.id}`} type={c.type} label={c.label} href={c.href} className="mx-0" />
      ))}
    </div>
  );
}

export function dedupe<T extends { type: string; id: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = `${c.type}:${c.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function AnswerMessage({ message, showSources = true, compact }: { message: MessageView; showSources?: boolean | "below-rail"; compact?: boolean }) {
  const t = useT("purser");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(segmentsText(message.segments));
    } catch {
      /* clipboard blocked */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  const hasText = message.segments.some((s) => s.kind !== "text" || s.text.trim());
  return (
    <article aria-label={t("answer.label")} className="group/answer motion-safe:animate-up">
      <AnswerHead at={message.createdAt} />
      <div className={cn(compact ? "ps-0" : "md:ps-[26px]")}>
        <ToolLine tools={message.tools} />
        {hasText && <Segments segments={message.segments} />}
        {message.stopKey && (
          <Note tone="warn" icon={<IconAlert size={13} />}>
            {t(message.stopKey as "stopped.failed")}
          </Note>
        )}
        {message.readUntrusted && (
          <Note tone="neutral" icon={<IconOutside size={13} />}>
            {t("answer.readOutside")}
          </Note>
        )}
        {message.drafts.length > 0 && (
          <section aria-label={t("drafts.title")} className="mt-4 flex flex-col gap-2">
            <h3 className="m-0 text-[12px] font-medium text-ink-4">{t("drafts.title")}</h3>
            {message.drafts.map((d, i) => (
              <DraftCard key={`${d.tool}-${i}`} draft={d} />
            ))}
          </section>
        )}
        {showSources && (
          <div className={cn(showSources === "below-rail" && "min-[1440px]:hidden")}>
            <SourcesRow citations={message.citations} />
          </div>
        )}
        {hasText && (
          <div className="mt-2 flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover/answer:opacity-100 md:group-focus-within/answer:opacity-100">
            <button
              type="button"
              onClick={copy}
              className="inline-flex h-7 items-center gap-1.5 rounded-control px-2 text-[12px] text-ink-4 hover:bg-hover hover:text-ink max-md:h-11 pointer-coarse:h-11"
            >
              {copied ? <IconCheck size={12} className="text-ok-ink" /> : <IconCopy size={12} />}
              {copied ? t("answer.copied") : t("answer.copy")}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/** The answer while it streams: the running step, then the text token by token. */
export function LiveAnswerView({ live, compact }: { live: LiveAnswer | null; compact?: boolean }) {
  const t = useT("purser");
  const step = live ? liveStepLabel(live) : null;
  const text = (live?.text ?? "").replace(/\[\[\s*[a-z_]+\s*:\s*[0-9a-fA-F-]{36}\s*\]\]/g, "").replace(/[ \t]{2,}/g, " ");
  return (
    <article aria-label={t("answer.writing")} aria-busy="true" className="motion-safe:animate-up">
      <AnswerHead live />
      <div className={cn(compact ? "ps-0" : "md:ps-[26px]")}>
        {live && live.tools.length > 0 && (
          <ul className="m-0 mb-2 flex list-none flex-wrap gap-1.5 p-0">
            {live.tools.map((x) => (
              <li key={x.callId} className={cn("inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[11.5px]", x.status === "running" ? "text-ink-3" : QUIET.includes(x.status) ? "text-ink-4" : "text-ink-4")}>
                {x.status === "running" ? <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-action" /> : QUIET.includes(x.status) ? <IconLock size={10} /> : <IconCheck size={10} className="text-ok-ink" />}
                {x.label ?? toolLabel(t, x.name)}
              </li>
            ))}
          </ul>
        )}
        {text ? (
          <div className="relative">
            <Segments segments={[{ kind: "text", text }]} />
            <span aria-hidden="true" className="mt-1 inline-block h-[1.05em] w-[2px] animate-pulse bg-ink-3" />
          </div>
        ) : (
          <p className="ai-shimmer m-0 text-[13.5px] font-medium" role="status">
            {step ?? t("answer.thinking")}
          </p>
        )}
      </div>
    </article>
  );
}

export function StoppedNote() {
  const t = useT("purser");
  return (
    <p role="status" className="m-0 flex items-center gap-2 text-[12.5px] text-ink-4 md:ps-[26px]">
      <IconInfo size={13} />
      {t("answer.stoppedByYou")}
    </p>
  );
}
