import type { Tone } from "@/lib/api/core/types";
import type { DocumentSummary } from "@/lib/api/documents/legacy";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/format";
import { Pill, StatusLabel } from "@/components/ui/primitives";

export function reviewState(d: DocumentSummary): { label: string; tone: Tone } {
  switch (d.review) {
    case "reading":
      return { label: "Reading", tone: "neutral" };
    case "needs_review":
      return { label: "Needs review", tone: d.finding_counts.blocking > 0 ? "block" : "warn" };
    case "correction_requested":
      return { label: "Correction requested", tone: "info" };
    case "checked":
      return { label: "Checked", tone: "ok" };
  }
}

export function ReviewStatus({ doc }: { doc: DocumentSummary }) {
  const s = reviewState(doc);
  return <StatusLabel tone={s.tone}>{s.label}</StatusLabel>;
}

/** "2 blocking · 1 check", "All match", "Reading…" */
export function FindingsPill({ doc }: { doc: DocumentSummary }) {
  const c = doc.finding_counts;
  if (doc.extraction === "reading") return <span className="text-[12.5px] text-ink-4">Not checked yet</span>;
  if (c.total === 0) return <Pill tone="ok">All match</Pill>;
  const parts = [c.blocking ? `${c.blocking} blocking` : "", c.warning ? `${c.warning} check` : ""].filter(Boolean).join(" · ");
  const resolved = doc.review === "correction_requested" || doc.review === "checked";
  return <Pill tone={resolved ? "neutral" : c.blocking ? "block" : "warn"}>{resolved ? `${c.total} resolved` : parts}</Pill>;
}

export function ExtractionLabel({ doc, className }: { doc: DocumentSummary; className?: string }) {
  if (doc.extraction === "reading") return <span className={cn("ai-shimmer text-[12.5px] font-medium", className)}>Reading…</span>;
  if (doc.extraction === "failed") return <StatusLabel tone="block" className={className}>Couldn’t read</StatusLabel>;
  return <span className={cn("text-[12.5px] text-ink-2", className)}>Read · {doc.fields_count} fields</span>;
}

export function sourceLine(doc: DocumentSummary): string {
  return doc.source.via ? `${doc.source.from} via ${doc.source.via}` : doc.source.from;
}

export function receivedLabel(iso: string): string {
  return `${formatDate(iso)} · ${formatTime(iso)}`;
}
