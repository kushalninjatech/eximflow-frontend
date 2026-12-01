"use client";

import { Fragment } from "react";
import { pageImageUrl, type DocumentDetail, type Finding, type PaperRow, type PaperSpan } from "@/lib/api/documents/legacy";
import { cn } from "@/lib/cn";
import styles from "./review.module.css";

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

export function circled(n: number): string {
  return CIRCLED[n - 1] ?? `(${n})`;
}

function labelTone(f: Finding): string {
  if (f.decision) return "text-ink-4";
  return f.severity === "blocking" ? "text-block-ink" : "text-warn-ink";
}

/** Highlight style per finding state: blocking pulses red, warnings get an amber outline, decided ones calm down. */
function highlight(f: Finding, active: boolean): string {
  return cn(
    "rounded-[3px] px-px text-left",
    f.decision
      ? "bg-ok-tint outline outline-1 outline-ok-line"
      : f.severity === "blocking"
        ? cn("bg-block-tint", styles.glow)
        : "bg-warn-tint outline-2 outline-[#f59e0b] outline",
    active && "ring-2 ring-action ring-offset-2 ring-offset-[#fdfdfb]",
  );
}

export function DocumentPaper({
  doc,
  zoom,
  activeField,
  flashField,
  onPick,
}: {
  doc: DocumentDetail;
  zoom: number;
  activeField: string | null;
  flashField: string | null;
  onPick: (field: string) => void;
}) {
  const byField = new Map(doc.findings.map((f) => [f.field, f]));

  const span = (s: PaperSpan, key: number) => {
    const f = s.field ? byField.get(s.field) : undefined;
    if (!f) return <Fragment key={key}>{s.text}</Fragment>;
    return (
      <Fragment key={key}>
        {s.marker && <span className={cn("font-sans font-semibold", labelTone(f))} aria-hidden="true">{circled(f.n)} </span>}
        <button
          type="button"
          data-field={f.field}
          onClick={() => onPick(f.field)}
          aria-label={`Finding ${f.n}: ${f.title}. Shows “${s.text}”`}
          className={cn(highlight(f, activeField === f.field), flashField === f.field && styles.flash, "cursor-pointer")}
        >
          {s.text}
        </button>
      </Fragment>
    );
  };

  if (!doc.layout) {
    return <PageImage doc={doc} zoom={zoom} activeField={activeField} onPick={onPick} />;
  }

  return (
    <div
      className="mono relative w-full max-w-[700px] animate-up overflow-hidden rounded bg-[#fdfdfb] p-[26px] text-[10.5px] leading-[1.55] text-[#2a3546] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)] max-sm:p-3"
      style={{ zoom }}
      aria-label={`${doc.title}, page 1 of ${doc.page_count}`}
      role="document"
    >
      <div className={styles.scan} aria-hidden="true" />
      <div className="border border-[#a1a1aa]">
        {doc.layout.map((row, i) => (
          <Row key={i} row={row} first={i === 0} byField={byField} span={span} />
        ))}
      </div>
    </div>
  );
}

function Row({ row, first, byField, span }: { row: PaperRow; first: boolean; byField: Map<string, Finding>; span: (s: PaperSpan, k: number) => React.ReactNode }) {
  if (row.heading) {
    return (
      <div className={cn("flex flex-wrap justify-between gap-2 px-2.5 py-2 font-sans", !first && "border-t border-[#a1a1aa]")}>
        <strong className="text-[13px] tracking-[0.02em]">{row.heading.title}</strong>
        <span>{row.heading.reference}</span>
      </div>
    );
  }
  const cols = row.cols ?? [1];
  return (
    <div className={cn("grid", !first && "border-t border-[#a1a1aa]")} style={{ gridTemplateColumns: cols.map((c) => `minmax(0,${c}fr)`).join(" ") }}>
      {row.cells.map((cell, j) => {
        const lf = cell.label_field ? byField.get(cell.label_field) : undefined;
        return (
          <div key={j} className={cn("min-w-0 px-2.5 py-2 [overflow-wrap:anywhere]", j > 0 && "border-l border-[#a1a1aa]")}>
            {cell.label && (
              <div className={lf ? cn("font-sans font-semibold", labelTone(lf)) : "text-ink-4"}>
                {lf ? `${circled(lf.n)} ${cell.label}` : cell.label}
              </div>
            )}
            {cell.lines.map((line, k) => (
              <div key={k}>{line.map(span)}</div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Backend mode: the rendered page image with evidence boxes from each finding's field. */
function PageImage({ doc, zoom, activeField, onPick }: { doc: DocumentDetail; zoom: number; activeField: string | null; onPick: (field: string) => void }) {
  const boxes = doc.findings
    .map((f) => ({ f, box: doc.fields.find((x) => x.key === f.field)?.evidence.bbox }))
    .filter((x): x is { f: Finding; box: [number, number, number, number] } => !!x.box);
  return (
    <div className="relative w-full max-w-[700px] overflow-hidden rounded bg-white shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]" style={{ zoom }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated API page render, sized by the page itself */}
      <img src={pageImageUrl(doc.id, 1)} alt={`${doc.title}, page 1 of ${doc.page_count}`} className="block h-auto w-full" />
      {boxes.map(({ f, box }) => (
        <button
          key={f.id}
          type="button"
          data-field={f.field}
          onClick={() => onPick(f.field)}
          aria-label={`Finding ${f.n}: ${f.title}`}
          className={cn("absolute", highlight(f, activeField === f.field), "bg-transparent")}
          style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
        />
      ))}
    </div>
  );
}
