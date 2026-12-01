"use client";

// PRN-12 Certificate of origin data
import { Cell, Declarations, Grid, KV, PartyBody, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout, Num, transportCells } from "./shared";

export const CertificateOfOrigin = makeLayout<"certificate-of-origin">((d, ctx) => ({
  title: ctx.t("kinds.certificate-of-origin"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} subtitle={ctx.t("doc.coo.subtitle", { scheme: d.scheme, body: d.issuingBody })} />
      <Grid cols={2}>
        <Cell label={ctx.t("doc.coo.exporter")}>
          <PartyBody party={d.exporter} ctx={ctx} />
        </Cell>
        <Cell label={ctx.t("doc.label.consignee")}>
          <PartyBody party={d.consignee} ctx={ctx} />
        </Cell>
      </Grid>
      <Grid cols={4}>
        <Cell label={ctx.t("doc.coo.scheme")}>
          <KV>{d.scheme}</KV>
        </Cell>
        <Cell label={ctx.t("doc.coo.issuingBody")}>
          <KV>{d.issuingBody}</KV>
        </Cell>
        <Cell label={ctx.t("doc.label.countryOfOrigin")}>
          <KV>{ctx.country(d.countryOfOrigin)}</KV>
        </Cell>
        <Cell label={ctx.t("doc.label.countryOfDestination")}>
          <KV>{ctx.country(d.countryOfDestination)}</KV>
        </Cell>
        {transportCells(d.transport, ctx, ["mode", "vessel", "pol", "pod"])}
      </Grid>
    </>
  ),
  table: {
    columns: [
      { key: "n", label: "#", width: 4, align: "center" },
      { key: "marks", label: ctx.t("doc.label.marks"), width: 14 },
      { key: "pk", label: ctx.t("doc.col.packages"), width: 13 },
      { key: "desc", label: ctx.t("doc.col.description"), width: 29 },
      { key: "hs", label: ctx.t("doc.col.hs"), width: 10 },
      { key: "crit", label: ctx.t("doc.coo.criterion"), width: 9, align: "center" },
      { key: "qty", label: ctx.t("doc.col.quantity"), width: 11, align: "end" },
      { key: "inv", label: ctx.t("doc.coo.invoice"), width: 12 },
    ],
    rows: d.items.map((it, i) => ({
      n: <Num>{i + 1}</Num>,
      marks: <span className="pr-mono pr-small pr-pre">{it.marks}</span>,
      pk: it.packages,
      desc: <span className="pr-desc">{it.description}</span>,
      hs: <span className="pr-mono">{it.hs}</span>,
      crit: <span className="pr-mono pr-strong">{it.criterion}</span>,
      qty: <Num>{ctx.qty(it.quantity)}</Num>,
      inv: <span className="pr-mono pr-small">{it.invoiceRef}</span>,
    })),
  },
  tail: [
    <Statement key="st">
      <p>{ctx.t("doc.coo.declaration", { origin: ctx.country(d.countryOfOrigin), destination: ctx.country(d.countryOfDestination) })}</p>
    </Statement>,
    ...(d.declarations.length ? [<Declarations key="decl" items={d.declarations} ctx={ctx} />] : []),
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} left={<p className="pr-small pr-muted">{ctx.t("doc.coo.note", { body: d.issuingBody })}</p>} />,
  ],
}), "CertificateOfOrigin");
