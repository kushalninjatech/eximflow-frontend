"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Evidence, Money } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { useNow } from "@/lib/use-now";
import { Button } from "@/components/ui/button";
import { Flag, MoneyText } from "@/components/ui/display";
import { useUiT } from "@/components/ui/i18n";
import { IconAlert, IconCheck, IconClose, IconEdit, IconLock, IconShield } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/text-input";
import { Tooltip } from "@/components/ui/overlay";
import { relativeTime } from "@/components/ui/lib/time";
import { EvidenceLink, ExplainPopover } from "./evidence";
import { AiMark, Confidence } from "./mark";

/* ------------------------------------------------------------ Autonomy */

export type AutonomyLevel = "always_ask" | "ask_if_unsure" | "act_then_tell" | "never";

const AUTONOMY_STYLE: Record<AutonomyLevel, string> = {
  always_ask: "border-line bg-panel text-ink-3",
  ask_if_unsure: "border-action-line bg-action-tint text-action",
  act_then_tell: "border-transparent ring-ai text-ink-2",
  never: "border-line bg-subtle text-ink-3",
};

/** The autonomy level a policy grants an action type: Always ask · Ask if unsure · Act, then tell me · Never automatic. */
export function AutonomyBadge({ level, className, withHint }: { level: AutonomyLevel; className?: string; withHint?: boolean }) {
  const t = useUiT();
  const badge = (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-medium", AUTONOMY_STYLE[level], className)}>
      {level === "never" ? <IconLock size={11} /> : level === "act_then_tell" ? <AiMark size={11} /> : <IconShield size={11} />}
      {t(`ai.autonomy.${level}`)}
    </span>
  );
  return withHint ? (
    <Tooltip content={t(`ai.autonomy.hint.${level}`)}>
      <span tabIndex={0} className="rounded-full">
        {badge}
      </span>
    </Tooltip>
  ) : (
    badge
  );
}

/* --------------------------------------------------------- Activity */

export type ActivityKind = "read" | "checked" | "decided" | "proposed" | "drafted" | "acted";
export type ActivityOutcome = "pending" | "approved" | "edited" | "rejected" | "sent" | "undone";

export interface AiActivity {
  id: string;
  kind: ActivityKind;
  /** "Logistics desk", "Document check". */
  source: string;
  text: ReactNode;
  at: string;
  outcome?: ActivityOutcome;
  /** Who resolved it ("Priya"). */
  by?: string;
  confidence?: number;
  evidence?: Evidence[];
  reasoning?: string;
  href?: string;
}

const OUTCOME_STYLE: Record<ActivityOutcome, string> = {
  pending: "bg-warn-tint text-warn-ink",
  approved: "bg-ok-tint text-ok-ink",
  sent: "bg-ok-tint text-ok-ink",
  edited: "bg-action-tint text-action",
  rejected: "bg-subtle text-ink-4",
  undone: "bg-subtle text-ink-4",
};

/** One line of a record's AI activity: what AI read, decided or proposed, and what happened. */
export function AiActivityItem({ item, className }: { item: AiActivity; className?: string }) {
  const t = useUiT();
  const now = useNow(60_000);
  const locale = getLocaleContext().formatLocale;
  return (
    <div className={cn("flex gap-3 py-2.5", className)}>
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-ai-tint">
        <AiMark size={13} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-ink-4">
          <span className="font-medium text-ink-3">{item.source}</span>
          <span>· {t(`ai.activity.${item.kind}`)}</span>
          <time suppressHydrationWarning dateTime={item.at} className="ms-auto tabular-nums">
            {relativeTime(item.at, now, locale)}
          </time>
        </div>
        <div className="mt-0.5 text-[13.5px] leading-5 text-ink">{item.href ? <Link href={item.href} className="text-ink hover:text-action">{item.text}</Link> : item.text}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {item.outcome && (
            <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[11.5px] font-medium", OUTCOME_STYLE[item.outcome])}>
              {item.by ? t("ai.outcomeBy", { outcome: t(`ai.outcome.${item.outcome}`), by: item.by }) : t(`ai.outcome.${item.outcome}`)}
            </span>
          )}
          {item.confidence !== undefined && <Confidence value={item.confidence} />}
          {(item.reasoning || item.evidence?.length) && <ExplainPopover explanation={{ reasoning: item.reasoning, confidence: item.confidence, evidence: item.evidence }} />}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ ApprovalCard */

export interface RiskFlag {
  key: "first_contact" | "bank_change" | "above_limit" | "new_recipient" | string;
  label?: string;
}

export interface ApprovalCardProps {
  /** What will happen, verb first: "Send payment reminder for INV-26-0091". */
  title: string;
  /** "Collections desk". */
  source: string;
  recipient?: { name: string; country?: string; channel?: string; detail?: string };
  /** Why, in a sentence. */
  why?: ReactNode;
  amount?: Money;
  evidence?: Evidence[];
  risks?: RiskFlag[];
  /** The autonomy policy that routed it here. */
  policy?: { level: AutonomyLevel; label?: string };
  confidence?: number;
  /** Preview of what will be sent (email body, document summary). */
  preview?: ReactNode;
  /** Verb-first label for the approve action ("Approve & send"). */
  approveLabel?: string;
  /** Seconds the person can undo after approving (0 = no undo window). */
  undoSeconds?: number;
  onApprove: () => void | Promise<unknown>;
  onUndo?: () => void;
  onEdit?: () => void;
  onReject: (reason: string) => void | Promise<unknown>;
  /** Already resolved (from the server). */
  resolved?: "sent" | "rejected";
  className?: string;
  /** Keyboard selection inside a queue (J/K). */
  selected?: boolean;
}

/**
 * "Waiting for you": what will happen, to whom, why, evidence, risk flags and the policy. A approves,
 * E edits, R rejects (with a reason) while the card has focus. After approval: an undo countdown, then "Sent for you".
 */
export function ApprovalCard(props: ApprovalCardProps) {
  const { title, source, recipient, why, amount, evidence, risks, policy, confidence, preview, approveLabel, undoSeconds = 30, onApprove, onUndo, onEdit, onReject, resolved, className, selected } = props;
  const t = useUiT();
  const [phase, setPhase] = useState<"open" | "rejecting" | "undo" | "sent" | "rejected">(resolved ?? "open");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const now = useNow(phase === "undo" ? 250 : 60_000);
  const ref = useRef<HTMLElement>(null);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (phase === "undo" && left === 0) {
      const id = setTimeout(() => setPhase("sent"), 0);
      return () => clearTimeout(id);
    }
  }, [phase, left]);
  useEffect(() => {
    if (selected) ref.current?.focus();
  }, [selected]);

  const approve = async () => {
    setBusy(true);
    try {
      await onApprove();
      if (undoSeconds > 0) {
        setDeadline(Date.now() + undoSeconds * 1000);
        setPhase("undo");
      } else setPhase("sent");
    } finally {
      setBusy(false);
    }
  };
  const reject = async () => {
    if (!reason.trim()) return;
    setBusy(true);
    try {
      await onReject(reason.trim());
      setPhase("rejected");
    } finally {
      setBusy(false);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || phase !== "open" || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "a") {
      e.preventDefault();
      void approve();
    } else if (k === "e" && onEdit) {
      e.preventDefault();
      onEdit();
    } else if (k === "r") {
      e.preventDefault();
      setPhase("rejecting");
    }
  };
  const risky = !!risks?.length;
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");

  return (
    <article
      ref={ref}
      tabIndex={0}
      onKeyDown={onKey}
      aria-label={title}
      className={cn("rounded-card border bg-panel shadow-raise outline-none transition-[box-shadow,border-color] focus-visible:border-action focus-visible:ring-3 focus-visible:ring-action/15", selected ? "border-action" : "border-hairline", (phase === "sent" || phase === "rejected") && "opacity-80", className)}
    >
      <header className="flex items-start gap-3 px-4 pb-2 pt-3.5">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ai-tint">
          <AiMark size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-4">
            <span className="font-medium text-ink-3">{source}</span>
            {policy && <AutonomyBadge level={policy.level} className="h-5 px-2 text-[11px]" withHint />}
            {confidence !== undefined && <Confidence value={confidence} />}
          </div>
          <h3 className="m-0 mt-1 text-[14.5px] font-semibold leading-5 text-ink">{title}</h3>
          {recipient && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3">
              <span className="text-ink-4">{t("ai.approval.to")}</span>
              {recipient.country && <Flag country={recipient.country} size={14} />}
              <span className="font-medium text-ink-2">{recipient.name}</span>
              {recipient.detail && <span className="text-ink-4">· {recipient.detail}</span>}
              {recipient.channel && <span className="text-ink-4">· {recipient.channel}</span>}
            </div>
          )}
        </div>
        {amount && <MoneyText amount={amount.amount} currency={amount.currency} size="lg" className="shrink-0" />}
      </header>

      <div className="flex flex-col gap-2.5 px-4 pb-3 ps-14">
        {why && <p className="m-0 text-[13px] leading-5 text-ink-3">{why}</p>}
        {risky && (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label={t("ai.approval.risks")}>
            {risks!.map((r) => (
              <li key={r.key} className="inline-flex h-6 items-center gap-1 rounded-full border border-warn-line bg-warn-tint px-2 text-[11.5px] font-medium text-warn-ink">
                <IconAlert size={11} />
                {r.label ?? t(`ai.approval.risk.${r.key}`)}
              </li>
            ))}
          </ul>
        )}
        {preview && <div className="rounded-control border border-hairline bg-subtle px-3 py-2.5 text-[13px] leading-5 text-ink-2">{preview}</div>}
        {!!evidence?.length && (
          <div className="-mx-2 flex flex-col">
            {evidence.slice(0, 2).map((e, i) => (
              <EvidenceLink key={i} evidence={e} compact />
            ))}
          </div>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-hairline px-4 py-2.5">
        {phase === "open" && (
          <>
            <Button variant="primary" size="sm" onClick={approve} loading={busy} icon={<IconCheck size={13} />}>
              {approveLabel ?? t("ai.approval.approve")}
            </Button>
            {onEdit && (
              <Button variant="secondary" size="sm" onClick={onEdit} icon={<IconEdit size={13} />}>
                {t("ai.approval.edit")}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setPhase("rejecting")} icon={<IconClose size={12} />}>
              {t("ai.approval.reject")}
            </Button>
            <span className="ms-auto hidden items-center gap-1.5 text-[11.5px] text-ink-5 md:flex" aria-hidden="true">
              <Kbd>A</Kbd>
              {onEdit && <Kbd>E</Kbd>}
              <Kbd>R</Kbd>
            </span>
          </>
        )}
        {phase === "rejecting" && (
          <form
            className="flex w-full flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void reject();
            }}
          >
            <Textarea label={t("ai.approval.reasonLabel")} value={reason} onChange={setReason} rows={2} autoFocus placeholder={t("ai.approval.reasonPlaceholder")} hint={t("ai.approval.reasonHint")} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPhase("open")}>
                {t("dialog.cancel")}
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={!reason.trim()} loading={busy}>
                {t("ai.approval.rejectConfirm")}
              </Button>
            </div>
          </form>
        )}
        {phase === "undo" && (
          <div className="flex w-full items-center gap-3 text-[13px]" role="status">
            <span className="font-medium tabular-nums text-ink-2">{t("ai.approval.sendingIn", { time: `${mm}:${ss}` })}</span>
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                onUndo?.();
                setPhase("open");
              }}
            >
              {t("toast.undo")}
            </Button>
          </div>
        )}
        {phase === "sent" && (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ok-ink" role="status">
            <IconCheck size={13} />
            {t("ai.approval.sent")}
          </span>
        )}
        {phase === "rejected" && (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-4" role="status">
            {t("ai.approval.rejected")}
          </span>
        )}
      </footer>
    </article>
  );
}
