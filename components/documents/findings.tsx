"use client";

// The document check's findings on a generated document (DOC-04, DOC-05): blocking first, each with the rule, why
// it fails and the suggested fix. A finding on a field the editor can change links to that field.
import Link from "next/link";
import { cn } from "@/lib/cn";
import { StatusText } from "@/components/patterns";
import { IconArrowRight, IconCheckCircle } from "@/components/ui/icons";
import type { FindingSummary } from "@/lib/api/documents";
import { SEVERITY_ORDER, SEVERITY_TONE, humanSource } from "@/lib/api/documents/logic";
import { useDocT } from "./shared";

export function FindingsList({ findings, loading, editHref, onFix, className }: { findings: FindingSummary[]; loading?: boolean; editHref?: string | null; onFix?: (f: FindingSummary) => void; className?: string }) {
  const t = useDocT();
  if (loading) return <span className="skeleton block h-24 rounded-card" aria-hidden="true" />;
  if (!findings.length)
    return (
      <p className={cn("m-0 flex items-center gap-2 rounded-card border border-ok-line bg-ok-tint px-3.5 py-3 text-[13px] text-ok-ink", className)}>
        <IconCheckCircle size={15} />
        {t("findings.allClear")}
      </p>
    );
  const sorted = [...findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-2 p-0", className)} aria-label={t("findings.label")}>
      {sorted.map((f) => (
        <li key={`${f.rule_key}:${f.field_key}`} className={cn("flex flex-col gap-1.5 rounded-card border bg-panel px-3.5 py-3", f.severity === "blocking" ? "border-block-line" : f.severity === "warning" ? "border-warn-line" : "border-hairline")}>
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium leading-5 text-ink">{f.rule_name}</span>
              {f.subject_source && <span className="block text-[12px] text-ink-4">{sourceName(f.subject_source)}</span>}
            </span>
            <StatusText tone={SEVERITY_TONE[f.severity]}>{t(`severity.${f.severity}`)}</StatusText>
          </div>
          <p className="m-0 text-[13px] leading-5 text-ink-2">{f.explanation}</p>
          {f.suggested_fix && <p className="m-0 text-[12.5px] leading-[18px] text-ink-3">{t("findings.fix", { fix: f.suggested_fix })}</p>}
          {onFix ? (
            <button type="button" onClick={() => onFix(f)} className="inline-flex items-center gap-1 self-start text-[12.5px] font-medium text-action hover:underline max-md:min-h-11">
              {t("findings.goToField")}
              <IconArrowRight size={12} className="rtl:-scale-x-100" />
            </button>
          ) : (
            editHref && (
              <Link href={editHref} className="inline-flex items-center gap-1 self-start text-[12.5px] font-medium text-action hover:underline max-md:min-h-11">
                {t("findings.openEditor")}
                <IconArrowRight size={12} className="rtl:-scale-x-100" />
              </Link>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

/** "invoice" → "Invoice" (the check names sources in lower case). */
function sourceName(source: string): string {
  const s = humanSource(source);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
