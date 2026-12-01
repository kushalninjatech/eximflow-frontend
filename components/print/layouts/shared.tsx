"use client";

/** Shared pieces for the layouts: the layout factory and the commercial-document table/totals used by five kinds. */
import { useMemo, type ReactNode } from "react";
import type { DocContext } from "@/lib/print/i18n";
import { commercialTotals, runningTotal, type CommercialTotals } from "@/lib/print/totals";
import type { CommercialDoc, Paper, PrintDataOf, PrintKind, Transport } from "@/lib/print/types";
import { Cell, KV, Letterhead, TotalsBlock, type TotalRow } from "../blocks";
import { PagedDocument, type DocFlow, type TableSpec } from "../paged";

export interface LayoutProps<K extends PrintKind> {
  data: PrintDataOf<K>;
  ctx: DocContext;
  paper: Paper;
  measureKey: string;
  firstPageOnly?: boolean;
  onPages?: (count: number) => void;
}

export type BuildFlow<K extends PrintKind> = (data: PrintDataOf<K>, ctx: DocContext) => DocFlow;

/** Turn a flow builder into a layout component. */
export function makeLayout<K extends PrintKind>(build: BuildFlow<K>, name: string) {
  function Layout({ data, ctx, paper, measureKey, firstPageOnly, onPages }: LayoutProps<K>) {
    const flow = useMemo(() => build(data, ctx), [data, ctx]);
    return <PagedDocument flow={flow} ctx={ctx} paper={paper} measureKey={measureKey} firstPageOnly={firstPageOnly} onPages={onPages} />;
  }
  Layout.displayName = name;
  Layout.build = build;
  return Layout;
}

export function Desc({ title, detail, sku }: { title: string; detail?: string; sku?: string }) {
  return (
    <>
      <div className="pr-desc">{title}</div>
      {(detail || sku) && (
        <div className="pr-detail">
          {detail}
          {detail && sku ? " · " : ""}
          {sku && <span className="pr-mono">{sku}</span>}
        </div>
      )}
    </>
  );
}

export function Num({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <span className="pr-num" data-testid={testId}>
      {children}
    </span>
  );
}

/** The line table of a commercial document: #, description, [HS], [origin], quantity, unit price, amount. */
export function tradeTable(doc: CommercialDoc, totals: CommercialTotals, ctx: DocContext, opts: { hs?: boolean; origin?: boolean } = {}): TableSpec {
  const cur = doc.currency;
  const columns: TableSpec["columns"] = [
    { key: "n", label: "#", width: 4, align: "center" },
    { key: "desc", label: ctx.t("doc.col.description"), width: opts.hs && opts.origin ? 34 : opts.hs ? 40 : 48 },
  ];
  if (opts.hs) columns.push({ key: "hs", label: ctx.t("doc.col.hs"), width: 11 });
  if (opts.origin) columns.push({ key: "origin", label: ctx.t("doc.col.origin"), width: 8 });
  columns.push(
    { key: "qty", label: ctx.t("doc.col.quantity"), width: 13, align: "end" },
    { key: "price", label: ctx.t("doc.col.unitPrice", { currency: cur }), width: 13, align: "end" },
    { key: "amount", label: ctx.t("doc.col.amount", { currency: cur }), width: 15, align: "end" },
  );
  return {
    columns,
    rows: doc.lines.map((l, i) => ({
      n: <Num>{i + 1}</Num>,
      desc: <Desc title={l.description} detail={l.detail} sku={l.sku} />,
      hs: <span className="pr-mono">{l.hs}</span>,
      origin: l.origin,
      qty: <Num>{ctx.qty(l.quantity)}</Num>,
      price: <Num>{ctx.num(l.unitPrice, Math.max(2, l.unitPrice.split(".")[1]?.length ?? 0))}</Num>,
      amount: <Num testId="line-amount">{ctx.amount(totals.lineAmounts[i], cur)}</Num>,
    })),
    carry: (upTo) => ({ amount: <Num>{ctx.amount(runningTotal(totals.lineAmounts, upTo, cur), cur)}</Num> }),
    empty: ctx.t("doc.table.empty"),
  };
}

export function chargeLabel(c: { kind: string; label?: string; rate?: string }, ctx: DocContext): string {
  const base = c.label ?? ctx.t(`doc.charge.${c.kind}`);
  return c.rate ? `${base} (${ctx.num(c.rate, c.rate.includes(".") ? c.rate.split(".")[1].length : 0)}%)` : base;
}

export function tradeTotals(doc: CommercialDoc, totals: CommercialTotals, ctx: DocContext, opts: { aside?: ReactNode; showAdvance?: boolean } = {}) {
  const rows: TotalRow[] = [{ label: ctx.t("doc.total.subtotal"), value: totals.subtotal }];
  for (const c of totals.charges) rows.push({ label: chargeLabel(c, ctx), value: c.amount });
  const incoterm = doc.incoterm ? ` ${doc.incoterm.code}` : "";
  rows.push({ label: ctx.t("doc.total.total", { incoterm }), value: totals.total, grand: true });
  if (opts.showAdvance && totals.advance) {
    rows.push({ label: chargeLabel(totals.advance, ctx), value: totals.advance.amount });
    rows.push({ label: ctx.t("doc.total.balance"), value: totals.balance });
  }
  const qty = totals.quantities.map((q) => ctx.qty(q)).join(" · ");
  return (
    <TotalsBlock
      rows={rows}
      currency={doc.currency}
      words={ctx.words(totals.total, doc.currency, doc.wordsSystem)}
      ctx={ctx}
      aside={
        <>
          {qty && (
            <div className="pr-small pr-muted" style={{ marginTop: "2.4mm" }}>
              {ctx.t("doc.total.quantity")}: <span className="pr-num pr-strong">{qty}</span>
            </div>
          )}
          {opts.aside}
        </>
      }
    />
  );
}

export { commercialTotals };

export function incotermText(doc: { incoterm?: { code: string; place: string; version?: string } }): string {
  if (!doc.incoterm) return "—";
  return `${doc.incoterm.code} ${doc.incoterm.place}${doc.incoterm.version ? ` (Incoterms® ${doc.incoterm.version})` : ""}`;
}

export function portText(p?: { name: string; code?: string }): ReactNode {
  if (!p) return "—";
  return (
    <>
      {p.name}
      {p.code && (
        <>
          {" "}
          <span className="pr-mono pr-muted">{p.code}</span>
        </>
      )}
    </>
  );
}

/** Transport cells: mode, ports, vessel/voyage, ETD/ETA. */
export function transportCells(tr: Transport | undefined, ctx: DocContext, which: ("mode" | "pol" | "pod" | "vessel" | "etd" | "eta" | "final" | "bl" | "booking" | "carrier")[]) {
  if (!tr) return null;
  const cells: Record<string, ReactNode> = {
    mode: (
      <Cell key="mode" label={ctx.t("doc.label.mode")}>
        <KV>{ctx.t(`doc.mode.${tr.mode}`)}</KV>
      </Cell>
    ),
    pol: (
      <Cell key="pol" label={ctx.t("doc.label.pol")}>
        <KV>{portText(tr.pol)}</KV>
      </Cell>
    ),
    pod: (
      <Cell key="pod" label={ctx.t("doc.label.pod")}>
        <KV>{portText(tr.pod)}</KV>
      </Cell>
    ),
    final: (
      <Cell key="final" label={ctx.t("doc.label.finalDestination")}>
        <KV>{tr.finalDestination}</KV>
      </Cell>
    ),
    vessel: (
      <Cell key="vessel" label={ctx.t("doc.label.vessel")}>
        <KV>{[tr.vessel, tr.voyage].filter(Boolean).join(" / ")}</KV>
      </Cell>
    ),
    etd: (
      <Cell key="etd" label={ctx.t("doc.label.etd")}>
        <KV>{tr.etd ? ctx.date(tr.etd) : ""}</KV>
      </Cell>
    ),
    eta: (
      <Cell key="eta" label={ctx.t("doc.label.eta")}>
        <KV>{tr.eta ? ctx.date(tr.eta) : ""}</KV>
      </Cell>
    ),
    bl: (
      <Cell key="bl" label={ctx.t("doc.label.bl")}>
        <KV mono>{tr.blNumber}</KV>
      </Cell>
    ),
    booking: (
      <Cell key="booking" label={ctx.t("doc.label.booking")}>
        <KV mono>{tr.bookingNumber}</KV>
      </Cell>
    ),
    carrier: (
      <Cell key="carrier" label={ctx.t("doc.label.carrier")}>
        <KV>{tr.carrier}</KV>
      </Cell>
    ),
  };
  return which.map((w) => cells[w]);
}

export function refCells(refs: { label: string; value: string }[] | undefined, ctx: DocContext) {
  return (refs ?? []).map((r) => (
    <Cell key={r.label} label={ctx.t(`doc.ref.${r.label}`)}>
      <KV mono>{r.value}</KV>
    </Cell>
  ));
}

/** Fill a grid row to `cols` with empty cells so hairlines line up. */
export function pad(cells: ReactNode[], cols: number): ReactNode[] {
  const flat = cells.filter(Boolean);
  const rem = flat.length % cols;
  if (!rem) return flat;
  return [...flat, ...Array.from({ length: cols - rem }, (_, i) => <div key={`pad-${i}`} className="pr-cell" />)];
}

/** Letterhead with the kind's title, the document number and date. */
export function DocHead({ d, ctx, title, subtitle, extra }: { d: { kind: string; issuer: CommercialDoc["issuer"]; number: string; date: string }; ctx: DocContext; title?: string; subtitle?: string; extra?: { label: string; value: ReactNode }[] }) {
  return <Letterhead issuer={d.issuer} title={title ?? ctx.t(`kinds.${d.kind}`)} subtitle={subtitle} number={d.number} date={d.date} ctx={ctx} extra={extra} />;
}
