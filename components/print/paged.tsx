"use client";

/**
 * A printed document as real pages. The layout gives a flow — head blocks, one line table, unbreakable tail
 * blocks — and this component measures every block at the sheet's content width (off screen, in millimetres
 * relative to a 100 mm ruler so CSS zoom can't skew it), paginates with `paginate()`, and renders fixed-size
 * sheets: column headers repeat, "Carried forward" / "Brought forward" rows carry running totals, the page footer
 * numbers pages in the document's language.
 */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MARGIN_MM, PAPER_MM } from "@/lib/print/kinds";
import type { DocContext } from "@/lib/print/i18n";
import { paginate, type PageSlice } from "@/lib/print/paginate";
import type { Paper } from "@/lib/print/types";

export type Align = "start" | "end" | "center";

export interface Column {
  key: string;
  label: ReactNode;
  /** Relative width; columns share the table width in proportion. */
  width: number;
  align?: Align;
}

export interface TableSpec {
  columns: Column[];
  /** One entry per line: a cell per column key. */
  rows: Record<string, ReactNode>[];
  /** Running totals for "Carried forward" / "Brought forward" rows, from rows [0, upTo). Keys are column keys. */
  carry?: (upTo: number) => Record<string, ReactNode>;
  /** A totals row printed under the last line (inside the table). */
  footer?: Record<string, ReactNode>;
  /** Shown when there are no rows. */
  empty?: string;
  /** Rows kept with the totals when they move to a new page. */
  keepWithTotals?: number;
}

export interface DocFlow {
  title: string;
  number: string;
  head: ReactNode;
  table?: TableSpec;
  tail: ReactNode[];
  /** The last tail block (signature) never starts a page alone. Default true. */
  keepLastWithPrevious?: boolean;
}

export interface Heights {
  head: number;
  cont: number;
  tableHead: number;
  rows: number[];
  carry: number;
  tail: number[];
}

/** Content box of one page in mm: paper minus margins and the footer band. */
export function pageBox(paper: Paper) {
  const p = PAPER_MM[paper];
  return {
    width: p.w,
    height: p.h,
    contentWidth: p.w - MARGIN_MM.side * 2,
    bodyHeight: p.h - MARGIN_MM.top - MARGIN_MM.bottom - MARGIN_MM.footer - 2,
  };
}

/** Fallback heights (server render, tests without layout): close to the measured ones for typical content. */
export function estimateHeights(flow: DocFlow): Heights {
  return {
    head: 92,
    cont: 13,
    tableHead: 12,
    rows: (flow.table?.rows ?? []).map(() => 9),
    carry: 6,
    tail: flow.tail.map(() => 26),
  };
}

const SAFETY_MM = 3;

const noopSubscribe = () => () => {};

export function paginateFlow(flow: DocFlow, h: Heights, paper: Paper): PageSlice[] {
  const rows = [...h.rows];
  const t = flow.table;
  // An empty table still prints its header and the "no lines" row.
  if (t && rows.length === 0) rows.push(h.carry * 2);
  return paginate({
    // A little slack below the measured height absorbs sub-pixel rounding and font hinting at small zoom.
    pageHeight: pageBox(paper).bodyHeight - SAFETY_MM,
    firstHead: h.head,
    contHead: h.cont,
    tableHead: t ? h.tableHead : 0,
    rows,
    carry: h.carry,
    tail: h.tail,
    keepWithTotals: t?.keepWithTotals ?? 1,
    // The closing block (signature) moves to a new page together with the block before it.
    keepWithPrevious: flow.tail.map((_, i) => i > 0 && i === flow.tail.length - 1 && flow.keepLastWithPrevious !== false),
  });
}

function alignClass(a?: Align) {
  return a === "end" ? "pr-end" : a === "center" ? "pr-center" : undefined;
}

function Colgroup({ columns }: { columns: Column[] }) {
  const total = columns.reduce((s, c) => s + c.width, 0);
  return (
    <colgroup>
      {columns.map((c) => (
        <col key={c.key} style={{ width: `${(c.width / total) * 100}%` }} />
      ))}
    </colgroup>
  );
}

function CarryRow({ spec, label, upTo }: { spec: TableSpec; label: string; upTo: number }) {
  const values = spec.carry?.(upTo) ?? {};
  // The label spans the columns before the first carried value (at least the first column).
  const found = spec.columns.findIndex((c, i) => i > 0 && values[c.key] !== undefined);
  const first = found === -1 ? spec.columns.length : found;
  return (
    <tr className="pr-carry">
      <td colSpan={first}>{label}</td>
      {first < spec.columns.length &&
        spec.columns.slice(first).map((c) => (
          <td key={c.key} className={alignClass(c.align)}>
            {values[c.key]}
          </td>
        ))}
    </tr>
  );
}

function TableSlice({ spec, start, end, brought, carried, ctx, measure }: { spec: TableSpec; start: number; end: number; brought: boolean; carried: boolean; ctx: DocContext; measure?: boolean }) {
  const isLast = end >= spec.rows.length;
  return (
    <div className="pr-block" data-m={measure ? "table" : undefined}>
      <table className="pr-table">
        <Colgroup columns={spec.columns} />
        <thead>
          <tr data-m={measure ? "th" : undefined}>
            {spec.columns.map((c) => (
              <th key={c.key} scope="col" className={alignClass(c.align)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {brought && <CarryRow spec={spec} label={ctx.t("doc.table.broughtForward")} upTo={start} />}
          {spec.rows.length === 0 && (
            <tr className="pr-empty" data-m={measure ? "row" : undefined}>
              <td colSpan={spec.columns.length}>{spec.empty ?? ctx.t("doc.table.empty")}</td>
            </tr>
          )}
          {spec.rows.slice(start, end).map((row, i) => (
            <Fragment key={start + i}>
              <tr data-m={measure ? "row" : undefined}>
                {spec.columns.map((c) => (
                  <td key={c.key} className={alignClass(c.align)}>
                    {row[c.key]}
                  </td>
                ))}
              </tr>
            </Fragment>
          ))}
          {isLast && spec.footer && (
            <tr className="pr-foot-row" data-m={measure ? "foot" : undefined}>
              {spec.columns.map((c) => (
                <td key={c.key} className={alignClass(c.align)}>
                  {spec.footer?.[c.key]}
                </td>
              ))}
            </tr>
          )}
          {carried && <CarryRow spec={spec} label={ctx.t("doc.table.carriedForward")} upTo={end} />}
          {measure && spec.carry && <CarryRow spec={spec} label={ctx.t("doc.table.carriedForward")} upTo={0} />}
        </tbody>
      </table>
    </div>
  );
}

function ContHeader({ flow, ctx }: { flow: DocFlow; ctx: DocContext }) {
  return (
    <div className="pr-cont">
      <span className="pr-cont-title">{flow.title}</span>
      <span className="pr-cont-meta">
        <span className="pr-mono">{flow.number}</span> · {ctx.t("doc.table.continued")}
      </span>
    </div>
  );
}

function measureFlow(root: HTMLElement): Heights | null {
  const ruler = root.querySelector<HTMLElement>("[data-m=ruler]");
  const px = ruler?.getBoundingClientRect().height ?? 0;
  if (!px) return null;
  const mm = (el: Element | null) => (el ? (el.getBoundingClientRect().height * 100) / px : 0);
  const table = root.querySelector("[data-m=table]");
  const rows = [...root.querySelectorAll("[data-m=row]")].map(mm);
  const foot = mm(root.querySelector("[data-m=foot]"));
  if (foot && rows.length) rows[rows.length - 1] += foot;
  const carryEl = root.querySelector("tr.pr-carry");
  const th = mm(root.querySelector("[data-m=th]"));
  // Table block = padding above + header + borders; everything that isn't a row.
  const tableHead = table ? mm(table) - rows.reduce((s, r) => s + r, 0) - mm(carryEl) + 0.6 : th;
  return {
    head: mm(root.querySelector("[data-m=head]")),
    cont: mm(root.querySelector("[data-m=cont]")),
    tableHead: Math.max(tableHead, th),
    rows,
    carry: carryEl ? mm(carryEl) : 6,
    tail: [...root.querySelectorAll("[data-m=tail]")].map(mm),
  };
}

export interface PagedDocumentProps {
  flow: DocFlow;
  ctx: DocContext;
  paper: Paper;
  /** Changes whenever content changes (kind, id, language, paper), so blocks are measured again. */
  measureKey: string;
  /** Render only the first page (gallery thumbnails). */
  firstPageOnly?: boolean;
  /** Told the page count whenever it changes (toolbar "3 pages"). */
  onPages?: (count: number) => void;
}

export function PagedDocument({ flow, ctx, paper, measureKey, firstPageOnly, onPages }: PagedDocumentProps) {
  const box = pageBox(paper);
  const ref = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ key: string; h: Heights } | null>(null);
  // The measuring copy is portalled to <body> so a zoomed canvas (phones, thumbnails) can't skew it.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const run = () => {
      if (!alive || !ref.current) return;
      const h = measureFlow(ref.current);
      if (h) setMeasured({ key: measureKey, h });
    };
    run();
    // Web fonts change line breaks: measure again once they have loaded.
    document.fonts?.ready.then(run).catch(() => {});
    return () => {
      alive = false;
    };
  }, [measureKey, mounted]);

  const heights = measured?.key === measureKey ? measured.h : estimateHeights(flow);
  const pages = useMemo(() => paginateFlow(flow, heights, paper), [flow, heights, paper]);
  const shown = firstPageOnly ? pages.slice(0, 1) : pages;
  const measuredNow = measured?.key === measureKey;
  useEffect(() => {
    if (measuredNow) onPages?.(pages.length);
  }, [measuredNow, pages.length, onPages]);
  const t = flow.table;

  return (
    <>
      {mounted &&
        createPortal(
          <div ref={ref} className="pr-measure pr-sheet" lang={ctx.lang} dir={ctx.dir} style={{ width: `${box.contentWidth}mm` }} aria-hidden="true">
            <div data-m="ruler" style={{ height: "100mm" }} />
            <div data-m="head">{flow.head}</div>
            <div data-m="cont">
              <ContHeader flow={flow} ctx={ctx} />
            </div>
            {t && <TableSlice spec={t} start={0} end={t.rows.length} brought={false} carried={false} ctx={ctx} measure />}
            {flow.tail.map((node, i) => (
              <div key={i} data-m="tail">
                {node}
              </div>
            ))}
          </div>,
          document.body,
        )}
      {shown.map((p) => (
        <article
          key={p.index}
          className="pr-sheet"
          lang={ctx.lang}
          dir={ctx.dir}
          data-page={p.index + 1}
          data-measured={measuredNow ? "true" : undefined}
          style={{ width: `${box.width}mm`, height: `${box.height}mm` }}
          aria-label={ctx.t("doc.page", { page: p.index + 1, pages: pages.length })}
        >
          <div className="pr-page">
            <div className="pr-body" style={{ height: `${box.bodyHeight}mm` }}>
              {p.head === "first" ? flow.head : <ContHeader flow={flow} ctx={ctx} />}
              {t && (p.rows[1] > p.rows[0] || (t.rows.length === 0 && p.index === 0)) && (
                <TableSlice spec={t} start={p.rows[0]} end={p.rows[1]} brought={p.broughtForward} carried={p.carriedForward} ctx={ctx} />
              )}
              {flow.tail.slice(p.tail[0], p.tail[1]).map((node, i) => (
                <Fragment key={p.tail[0] + i}>{node}</Fragment>
              ))}
            </div>
            <footer className="pr-foot">
              <span>
                <b>{flow.title}</b> · <span className="pr-mono">{flow.number}</span>
              </span>
              <span className="pr-num" data-testid="page-number">
                {ctx.t("doc.page", { page: p.index + 1, pages: pages.length })}
              </span>
            </footer>
          </div>
        </article>
      ))}
    </>
  );
}
