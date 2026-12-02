"use client";

// PRN-15 Dangerous goods declaration (IMDG multimodal form)
import { Cell, Grid, KV, PartyBody, Section, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout, Num, transportCells } from "./shared";

export const DgDeclaration = makeLayout<"dg-declaration">((d, ctx) => ({
  title: ctx.t("kinds.dg-declaration"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} subtitle={ctx.t("doc.dg.subtitle")} />
      <Grid cols={3}>
        <Cell label={ctx.t("doc.label.shipper")}>
          <PartyBody party={d.shipper} ctx={ctx} />
        </Cell>
        <Cell label={ctx.t("doc.label.consignee")}>
          <PartyBody party={d.consignee} ctx={ctx} />
        </Cell>
        <Cell label={ctx.t("doc.label.carrier")}>
          <KV>{d.carrier}</KV>
          <span className="pr-cap" style={{ marginTop: "2mm" }}>{ctx.t("doc.label.booking")}</span>
          <KV mono>{d.bookingNumber}</KV>
        </Cell>
      </Grid>
      <Grid cols={4}>{transportCells(d.transport, ctx, ["vessel", "pol", "pod", "final"])}</Grid>
    </>
  ),
  table: {
    columns: [
      { key: "un", label: ctx.t("doc.dg.un"), width: 9 },
      { key: "name", label: ctx.t("doc.dg.properName"), width: 31 },
      { key: "cls", label: ctx.t("doc.dg.class"), width: 9, align: "center" },
      { key: "pg", label: ctx.t("doc.dg.pg"), width: 6, align: "center" },
      { key: "fp", label: ctx.t("doc.dg.flashPoint"), width: 9, align: "end" },
      { key: "ems", label: "EmS", width: 11 },
      { key: "pk", label: ctx.t("doc.col.packages"), width: 13 },
      { key: "w", label: ctx.t("doc.dg.weights"), width: 12, align: "end" },
    ],
    rows: d.goods.map((g) => ({
      un: <span className="pr-mono pr-strong">{ctx.t("doc.dg.unNumber", { number: g.un })}</span>,
      name: (
        <>
          <div className="pr-desc">{g.properName}</div>
          <div className="pr-detail">
            {[g.marinePollutant ? ctx.t("doc.dg.marinePollutant") : null, g.limitedQuantity ? ctx.t("doc.dg.limitedQuantity") : null].filter(Boolean).join(" · ")}
          </div>
        </>
      ),
      cls: (
        <span className="pr-strong">
          {g.cls}
          {g.subsidiary ? ` (${g.subsidiary})` : ""}
        </span>
      ),
      pg: g.packingGroup,
      fp: g.flashPoint ? <Num>{g.flashPoint}</Num> : "—",
      ems: <span className="pr-mono" style={{ whiteSpace: "nowrap" }}>{g.ems}</span>,
      pk: g.packages,
      w: (
        <>
          <Num>{ctx.num(g.netKg, 1)}</Num>
          <div className="pr-detail">
            <Num>{ctx.num(g.grossKg, 1)}</Num>
          </div>
        </>
      ),
    })),
  },
  tail: [
    <Grid key="ctr" cols={4}>
      {d.containers.map((c) => (
        <Cell key={c.number} label={ctx.t("doc.col.container")}>
          <KV mono>{c.number}</KV>
          <div className="pr-small pr-muted">
            {c.type} · <span className="pr-mono">{c.seal}</span>
          </div>
        </Cell>
      ))}
      <Cell label={ctx.t("doc.dg.emergency")} span={d.containers.length % 4 === 3 ? undefined : 2}>
        <KV>{d.emergency.name}</KV>
        <div className="pr-mono pr-small">{d.emergency.phone}</div>
      </Cell>
    </Grid>,
    <div key="decl" className="pr-block">
      <div className="pr-grid pr-grid-2">
        <Cell label={ctx.t("doc.dg.shipperDeclaration")}>
          <p className="pr-small" style={{ margin: 0 }}>
            {ctx.t("doc.dg.shipperText")}
          </p>
        </Cell>
        <Cell label={ctx.t("doc.dg.packingCertificate")}>
          <p className="pr-small" style={{ margin: 0 }}>
            {ctx.t("doc.dg.packingText")}
          </p>
          <div className="pr-small pr-muted" style={{ marginTop: "1.6mm" }}>
            {d.packingCertificate.name} · {d.packingCertificate.place} · {ctx.date(d.packingCertificate.date)}
          </div>
        </Cell>
      </div>
    </div>,
    <Section key="note" label={ctx.t("doc.dg.handling")}>
      <Statement>
        <p className="pr-small">{ctx.t("doc.dg.handlingText")}</p>
      </Statement>
    </Section>,
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
  ],
}), "DgDeclaration");
