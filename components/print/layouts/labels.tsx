"use client";

// PRN-19 Labels and shipping marks
import type { ReactNode } from "react";
import type { DocContext } from "@/lib/print/i18n";
import type { LabelsData } from "@/lib/print/types";
import { DocHead, makeLayout, Num } from "./shared";

/** Deterministic bar pattern from the label text (a visual code-128 stand-in; the real code comes from the backend render). */
function Bars({ value }: { value: string }) {
  const widths: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    widths.push((c % 3) + 1, ((c >> 2) % 2) + 1);
  }
  return (
    <div className="pr-bars" aria-hidden="true">
      {widths.map((w, i) => (
        <i key={i} style={{ width: `${w * 0.32}mm`, marginInlineEnd: `${((i % 2) + 1) * 0.3}mm`, opacity: i % 2 ? 0 : 1 }} />
      ))}
    </div>
  );
}

function Label({ d, ctx, n, l }: { d: LabelsData; ctx: DocContext; n: number; l: LabelsData["labels"][number] }) {
  return (
    <div className="pr-label" data-testid="label">
      <div className="pr-label-row" style={{ borderTop: 0, paddingTop: 0 }}>
        <div>
          <span className="pr-cap">{ctx.t("doc.label.consignee")}</span>
          <div className="pr-strong">{d.consignee.name}</div>
          <div className="pr-small">
            {d.destination.name} · {ctx.country(d.destination.country)}
          </div>
        </div>
        <div className="pr-end">
          <span className="pr-cap">{ctx.t("doc.labels.package")}</span>
          <div className="pr-label-big pr-num">
            {n} / {d.totalPackages}
          </div>
        </div>
      </div>
      <div className="pr-label-row">
        <div>
          <span className="pr-cap">{ctx.t("doc.labels.product")}</span>
          <div className="pr-strong">{d.product}</div>
          <div className="pr-small pr-mono">{d.sku}</div>
        </div>
        <div className="pr-end">
          <span className="pr-cap">{ctx.t("doc.ref.buyerPo")}</span>
          <div className="pr-mono pr-strong">{d.orderRef}</div>
        </div>
      </div>
      <div className="pr-label-row">
        <span>
          <span className="pr-cap">{ctx.t("doc.labels.net")}</span>
          <Num>{ctx.num(l.netKg, 2)} kg</Num>
        </span>
        <span>
          <span className="pr-cap">{ctx.t("doc.labels.gross")}</span>
          <Num>{ctx.num(l.grossKg, 2)} kg</Num>
        </span>
        <span>
          <span className="pr-cap">{ctx.t("doc.col.batch")}</span>
          <span className="pr-mono">{l.batch}</span>
        </span>
        <span>
          <span className="pr-cap">{ctx.t("doc.labels.dims")}</span>
          <span className="pr-num">{l.dims}</span>
        </span>
      </div>
      <Bars value={`${d.orderRef}${n}`} />
      <div className="pr-label-row">
        <span className="pr-mono pr-small">
          {d.orderRef}-{String(n).padStart(4, "0")}
        </span>
        <span className="pr-handling">
          {d.handling.map((h) => (
            <span key={h}>{ctx.t(`doc.labels.handling.${h}`)}</span>
          ))}
        </span>
      </div>
    </div>
  );
}

export const Labels = makeLayout<"labels">((d, ctx) => {
  const all: ReactNode[] = [];
  for (const l of d.labels) for (let n = l.from; n <= l.to; n++) all.push(<Label key={n} d={d} ctx={ctx} n={n} l={l} />);
  // Two labels per row; each row is an unbreakable block.
  const rows: ReactNode[] = [];
  for (let i = 0; i < all.length; i += 2)
    rows.push(
      <div key={i} className="pr-block">
        <div className="pr-labels">{all.slice(i, i + 2)}</div>
      </div>,
    );
  return {
    title: ctx.t("kinds.labels"),
    number: d.number,
    head: <DocHead d={d} ctx={ctx} subtitle={ctx.t("doc.labels.subtitle", { count: d.totalPackages })} />,
    tail: rows,
  };
}, "Labels");
