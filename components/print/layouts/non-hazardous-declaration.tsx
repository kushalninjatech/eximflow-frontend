"use client";

// PRN-13 Non-hazardous declaration
import { Cell, Grid, KV, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout, Num, transportCells } from "./shared";

export const NonHazardousDeclaration = makeLayout<"non-hazardous-declaration">((d, ctx) => ({
  title: ctx.t("kinds.non-hazardous-declaration"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} />
      <div className="pr-block pr-letter-to">
        <span className="pr-cap">{ctx.t("doc.letter.to")}</span>
        <div className="pr-strong">{d.to}</div>
      </div>
      <Grid cols={4}>
        <Cell label={ctx.t("doc.label.booking")}>
          <KV mono>{d.bookingNumber}</KV>
        </Cell>
        <Cell label={ctx.t("doc.ref.commercialInvoice")}>
          <KV mono>{d.invoiceRef}</KV>
        </Cell>
        {transportCells(d.transport, ctx, ["vessel", "pol"])}
        <Cell label={ctx.t("doc.label.containers")} span="all">
          <KV mono>{d.containers.join(", ")}</KV>
        </Cell>
      </Grid>
      <Statement>
        <p>{ctx.t("doc.nonhaz.intro", { company: d.issuer.name })}</p>
      </Statement>
    </>
  ),
  table: {
    columns: [
      { key: "name", label: ctx.t("doc.nonhaz.product"), width: 34 },
      { key: "cas", label: ctx.t("doc.nonhaz.cas"), width: 14 },
      { key: "hs", label: ctx.t("doc.col.hs"), width: 13 },
      { key: "qty", label: ctx.t("doc.col.quantity"), width: 16, align: "end" },
      { key: "pack", label: ctx.t("doc.nonhaz.packing"), width: 23 },
    ],
    rows: d.products.map((p) => ({
      name: <span className="pr-desc">{p.name}</span>,
      cas: <span className="pr-mono">{p.cas ?? "—"}</span>,
      hs: <span className="pr-mono">{p.hs}</span>,
      qty: <Num>{ctx.qty(p.quantity)}</Num>,
      pack: p.packing,
    })),
  },
  tail: [
    <Statement key="st">
      <p>{ctx.t("doc.nonhaz.statement1")}</p>
      <p>{ctx.t("doc.nonhaz.statement2")}</p>
      <p>{ctx.t("doc.nonhaz.statement3")}</p>
    </Statement>,
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
  ],
}), "NonHazardousDeclaration");
