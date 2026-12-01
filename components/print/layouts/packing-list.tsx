"use client";

// PRN-05 Packing list
import { packingTotals } from "@/lib/print/totals";
import { Cell, Declarations, Grid, KV, PartyBody, Section, SignatureBlock } from "../blocks";
import { Desc, DocHead, makeLayout, Num, pad, refCells, transportCells } from "./shared";

export const PackingList = makeLayout<"packing-list">((d, ctx) => {
  const totals = packingTotals(d.lines);
  const kg = (v: string) => <Num>{ctx.kg(v)}</Num>;
  const containerRows = d.containers.map((c) => (
    <tr key={c.number}>
      <td>
        <span className="pr-mono pr-strong">{c.number}</span>
      </td>
      <td>{c.type}</td>
      <td>
        <span className="pr-mono">{c.seal}</span>
      </td>
      <td className="pr-end">{c.packages !== undefined ? <Num>{c.packages}</Num> : "—"}</td>
      <td className="pr-end">{c.netKg ? kg(c.netKg) : "—"}</td>
      <td className="pr-end">{c.grossKg ? kg(c.grossKg) : "—"}</td>
      <td className="pr-end">{c.cbm ? <Num>{ctx.num(c.cbm, 3)}</Num> : "—"}</td>
    </tr>
  ));
  return {
    title: ctx.t("kinds.packing-list"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} />
        <Grid cols={3}>
          <Cell label={ctx.t("doc.label.buyer")}>
            <PartyBody party={d.buyer} ctx={ctx} />
          </Cell>
          <Cell label={ctx.t("doc.label.consignee")}>
            <PartyBody party={d.consignee} ctx={ctx} />
          </Cell>
          <Cell label={ctx.t("doc.label.marks")}>
            <div className="pr-pre pr-mono pr-small">{d.marks}</div>
          </Cell>
        </Grid>
        <Grid cols={4}>
          {pad(
            [
              <Cell key="inv" label={ctx.t("doc.ref.commercialInvoice")}>
                <KV mono>{d.invoiceRef}</KV>
              </Cell>,
              ...(transportCells(d.transport, ctx, ["pol", "pod", "vessel", "booking", "etd"]) ?? []),
              ...refCells(d.references, ctx),
            ],
            4,
          )}
        </Grid>
      </>
    ),
    table: {
      columns: [
        { key: "pk", label: ctx.t("doc.col.packages"), width: 11 },
        { key: "desc", label: ctx.t("doc.col.description"), width: 33 },
        { key: "batch", label: ctx.t("doc.col.batch"), width: 11 },
        { key: "qty", label: ctx.t("doc.col.quantity"), width: 12, align: "end" },
        { key: "net", label: ctx.t("doc.col.netKg"), width: 11, align: "end" },
        { key: "gross", label: ctx.t("doc.col.grossKg"), width: 11, align: "end" },
        { key: "cbm", label: ctx.t("doc.col.cbm"), width: 9, align: "end" },
      ],
      rows: d.lines.map((l) => ({
        pk: (
          <>
            <div className="pr-mono pr-strong">{l.packageRange}</div>
            <div className="pr-detail">
              {l.packageCount} × {l.packageType}
            </div>
          </>
        ),
        desc: <Desc title={l.description} detail={[l.detail, l.container].filter(Boolean).join(" · ")} />,
        batch: <span className="pr-mono">{l.batch}</span>,
        qty: <Num>{ctx.qty(l.quantity)}</Num>,
        net: kg(l.netKg),
        gross: kg(l.grossKg),
        cbm: <Num>{ctx.num(l.cbm, 3)}</Num>,
      })),
      carry: (upTo) => {
        const t = packingTotals(d.lines, upTo);
        return { desc: ctx.t("doc.pl.packagesTotal", { count: t.packages }), net: kg(t.netKg), gross: kg(t.grossKg), cbm: <Num>{ctx.num(t.cbm, 3)}</Num> };
      },
      footer: {
        pk: ctx.t("doc.total.total", { incoterm: "" }),
        desc: ctx.t("doc.pl.packagesTotal", { count: totals.packages }),
        net: <Num testId="total-net">{ctx.kg(totals.netKg)}</Num>,
        gross: <Num testId="total-gross">{ctx.kg(totals.grossKg)}</Num>,
        cbm: <Num>{ctx.num(totals.cbm, 3)}</Num>,
      },
      keepWithTotals: 2,
    },
    tail: [
      <Section key="ctr" label={ctx.t("doc.label.containers")}>
        <table className="pr-table">
          <thead>
            <tr>
              <th>{ctx.t("doc.col.container")}</th>
              <th>{ctx.t("doc.col.type")}</th>
              <th>{ctx.t("doc.col.seal")}</th>
              <th className="pr-end">{ctx.t("doc.col.packages")}</th>
              <th className="pr-end">{ctx.t("doc.col.netKg")}</th>
              <th className="pr-end">{ctx.t("doc.col.grossKg")}</th>
              <th className="pr-end">{ctx.t("doc.col.cbm")}</th>
            </tr>
          </thead>
          <tbody>{containerRows}</tbody>
        </table>
      </Section>,
      ...(d.declarations.length ? [<Declarations key="decl" items={d.declarations} ctx={ctx} />] : []),
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
    ],
  };
}, "PackingList");
