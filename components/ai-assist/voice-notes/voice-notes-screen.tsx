// AIA-02 Voice notes
"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { clock } from "./player";
import { useMe } from "@/lib/api/me";
import { useAnyAiFeature } from "@/lib/api/ai-admin";
import { proposalProgress, useVoiceNotes, type VoiceNote, type VoiceNoteOrigin, type VoiceNoteStatus } from "@/lib/api/voice-notes";
import { citationHref } from "@/lib/api/purser";
import { Button, PartyChip, useToast } from "@/components/ui";
import { IconOutside, IconPlay, IconUpload } from "@/components/ui/icons";
import { DataTable, DateText, ListPage, NotStated, StatusText, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { CitationChip } from "@/components/purser/citation-chip";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { useParam } from "../shared";
import { UploadDialog, languageName } from "./upload-dialog";
import { VoiceNoteDrawer } from "./voice-note-drawer";

const ORIGINS: VoiceNoteOrigin[] = ["web", "app", "owner_whatsapp", "party_whatsapp", "call"];
const STATUSES: VoiceNoteStatus[] = ["uploaded", "transcribing", "transcribed", "reviewed", "failed"];

const STATUS_TONE: Record<VoiceNoteStatus, "neutral" | "warn" | "ok" | "block" | "info"> = {
  uploaded: "neutral",
  transcribing: "info",
  transcribed: "warn",
  reviewed: "ok",
  failed: "block",
};

function MicIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function VoiceNotesScreen() {
  const t = useT("purser");
  const toast = useToast();
  const { data: me } = useMe();
  const canWrite = !!me?.permissions.includes("trade:write");
  const ai = useAnyAiFeature("voice_notes");
  const [openId, setOpenId] = useParam("id");
  const [dialog, setDialog] = useState<"record" | "upload" | null>(null);

  const fields = useMemo<FilterField<VoiceNote>[]>(
    () => [
      { id: "origin", label: t("voice.col.origin"), type: "enum", options: ORIGINS.map((o) => ({ value: o, label: t(`voice.origin.${o}`) })), value: (r) => r.origin },
      { id: "status", label: t("voice.col.status"), type: "enum", options: STATUSES.map((s) => ({ value: s, label: t(`voice.status.${s}`) })), value: (r) => r.status },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "to_review", label: t("voice.quick.toReview"), clauses: [{ field: "status", op: "in", values: ["transcribed"] }] },
      { id: "from_parties", label: t("voice.quick.fromParties"), clauses: [{ field: "origin", op: "in", values: ["party_whatsapp"] }] },
    ],
    [t],
  );
  const list = useListState<VoiceNote>({ page: "voice-notes", fields, quickFilters: quick });
  const first = (field: string) => (list.clauses.find((c) => c.field === field && c.op === "in")?.values[0] ?? null) as never;
  const notes = useVoiceNotes({ q: list.q || null, origin: first("origin"), status: first("status"), include_archived: list.archived });
  // Several values for one filter narrow on the client (the endpoint takes one).
  const rows = useMemo(() => list.apply(notes.items, { search: () => list.q.trim() }), [list, notes.items]);

  usePaletteAction(canWrite ? { id: "voice-record", label: t("voice.record"), keywords: t("voice.paletteKeywords"), icon: "plus", run: () => setDialog("record") } : null);

  const columns = useMemo<TableColumn<VoiceNote>[]>(
    () => [
      {
        id: "recorded",
        header: t("voice.col.recorded"),
        kind: "date",
        width: 124,
        value: (r) => r.created_at,
        cell: (r) => <DateText value={r.created_at} mode="relative" />,
        card: "meta",
      },
      {
        id: "who",
        header: t("voice.col.who"),
        minWidth: 170,
        value: (r) => r.party?.name ?? r.recorded_by?.name ?? "",
        cell: (r) =>
          r.party ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <PartyChip name={r.party.name} country={r.party.country} size="sm" outside />
            </span>
          ) : (
            <span className="truncate font-medium text-ink">{r.recorded_by?.name ?? t("voice.someone")}</span>
          ),
        card: "title",
        hideable: false,
      },
      {
        id: "snippet",
        header: t("voice.col.snippet"),
        minWidth: 220,
        value: (r) => r.transcript?.translated_text ?? r.transcript?.text ?? "",
        cell: (r) =>
          r.transcript ? (
            <span dir="auto" className="block min-w-0 max-w-full truncate text-ink-3">
              {r.transcript.translated_text ?? r.transcript.text}
            </span>
          ) : (
            <span className="text-ink-4">{t("voice.noTranscript")}</span>
          ),
        card: "subtitle",
      },
      { id: "language", header: t("voice.col.language"), width: 150, hidden: true, value: (r) => r.language, cell: (r) => <span className="text-ink-3">{languageName(r.language)}</span>, card: "hidden" },
      {
        id: "length",
        header: t("voice.col.length"),
        width: 84,
        align: "end",
        value: (r) => Number(r.duration_seconds),
        cell: (r) => (
          <span className="mono inline-flex items-center gap-1 text-[12.5px] text-ink-3">
            <IconPlay size={10} />
            {clock(Number(r.duration_seconds) * 1000)}
          </span>
        ),
        card: "meta",
      },
      {
        id: "record",
        header: t("voice.col.record"),
        width: 150,
        value: (r) => r.subject?.label ?? "",
        cell: (r) => (r.subject ? <CitationChip type={r.subject.type} label={r.subject.label} href={citationHref(r.subject.type, r.subject.id)} className="mx-0" /> : <NotStated />),
        card: "hidden",
      },
      {
        id: "status",
        header: t("voice.col.status"),
        kind: "status",
        width: 148,
        value: (r) => r.status,
        cell: (r) => (r.untrusted ? <StatusText tone="neutral">{t("voice.status.inInbox")}</StatusText> : <StatusText tone={STATUS_TONE[r.status]}>{t(`voice.status.${r.status}`)}</StatusText>),
        card: "badge",
      },
      {
        id: "suggestions",
        header: t("voice.col.suggestions"),
        width: 140,
        value: (r) => proposalProgress(r.proposals).open,
        cell: (r) => {
          if (r.untrusted)
            return (
              <span className="inline-flex items-center gap-1 text-[12.5px] text-ink-4">
                <IconOutside size={12} />
                {t("voice.untrustedShort")}
              </span>
            );
          const p = proposalProgress(r.proposals);
          if (!p.total) return <span className="text-ink-4">—</span>;
          return (
            <span className="inline-flex items-center gap-2 text-[12.5px] tabular-nums text-ink-3">
              <span aria-hidden="true" className="relative h-1 w-10 overflow-hidden rounded-full bg-line">
                <span className={cn("absolute inset-y-0 start-0 rounded-full", p.open ? "bg-warn" : "bg-ok")} style={{ width: `${(p.decided / p.total) * 100}%` }} />
              </span>
              {t("voice.progress", { decided: p.decided, total: p.total })}
            </span>
          );
        },
        card: "meta",
      },
    ],
    [t],
  );

  return (
    <>
      <ListPage
        list={list}
        screen="AIA-02"
        title={t("voice.title")}
        noun={t("voice.nounPlural")}
        meta={ai.enabled ? t("voice.subtitle") : t("voice.aiOffShort")}
        count={notes.query.isSuccess ? rows.length : null}
        rememberView={false}
        savedViews={false}
        primaryAction={canWrite ? { label: t("voice.record"), onClick: () => setDialog("record"), shortcut: "R" } : null}
        moreActions={canWrite ? [{ id: "upload", label: t("voice.upload"), icon: <IconUpload size={14} />, onSelect: () => setDialog("upload") }] : []}
        searchPlaceholder={t("voice.search")}
        loading={notes.query.isLoading}
        error={notes.query.error}
        onRetry={() => void notes.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("voice.emptyTitle"), body: t("voice.empty"), primary: canWrite ? { label: t("voice.record"), onClick: () => setDialog("record") } : null }}
        toolbarExtra={
          canWrite ? (
            <Button size="sm" variant="secondary" icon={<MicIcon size={13} />} onClick={() => setDialog("upload")} className="max-md:hidden">
              {t("voice.upload")}
            </Button>
          ) : undefined
        }
      >
        <DataTable
          label={t("voice.title")}
          list={list}
          rows={rows}
          columns={columns}
          getRowId={(r) => r.id}
          sorting="client"
          onRowOpen={(r) => setOpenId(r.id, { push: true })}
          rowMuted={(r) => !!r.archived_at}
          hasMore={notes.hasMore}
          loadingMore={notes.isLoadingMore}
          onLoadMore={() => void notes.loadMore()}
          persistKey="voice-notes"
          selectable={false}
        />
      </ListPage>
      <VoiceNoteDrawer id={openId} onClose={() => setOpenId(null)} />
      <UploadDialog
        open={!!dialog}
        mode={dialog ?? "upload"}
        onClose={() => setDialog(null)}
        onUploaded={(n) => {
          toast(n.transcript ? t("voice.uploadedTranscribed") : t("voice.uploaded"), { tone: "ok" });
          setOpenId(n.id, { push: true });
        }}
      />
    </>
  );
}
