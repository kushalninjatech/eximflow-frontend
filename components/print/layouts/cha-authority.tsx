"use client";

// PRN-14 Letter of authority to the customs broker (CHA)
import { addressLines, Cell, Grid, KV, SignatureBlock, Statement, TextList } from "../blocks";
import { DocHead, makeLayout } from "./shared";

export const ChaAuthority = makeLayout<"cha-authority">((d, ctx) => ({
  title: ctx.t("kinds.cha-authority"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} />
      <div className="pr-block pr-letter-to">
        <span className="pr-cap">{ctx.t("doc.letter.to")}</span>
        <div className="pr-strong">{d.broker.name}</div>
        {addressLines(d.broker.address, ctx).map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <Grid cols={4}>
        <Cell label={ctx.t("doc.cha.licence")}>
          <KV mono>{d.broker.licence}</KV>
        </Cell>
        <Cell label={ctx.t("doc.cha.station")}>
          <KV>{d.customsStation}</KV>
        </Cell>
        <Cell label={ctx.t("doc.ref.shipment")}>
          <KV mono>{d.shipmentRef}</KV>
        </Cell>
        <Cell label={ctx.t("doc.ref.commercialInvoice")}>
          <KV mono>{d.invoiceRef}</KV>
        </Cell>
      </Grid>
      <div className="pr-block pr-letter-subject">{ctx.t("doc.cha.subject", { shipment: d.shipmentRef })}</div>
    </>
  ),
  tail: [
    <Statement key="body">
      <p>{ctx.t("doc.letter.salutation")}</p>
      <p>{ctx.t("doc.cha.body", { company: d.issuer.name, broker: d.broker.name, station: d.customsStation })}</p>
    </Statement>,
    <TextList key="scope" label={ctx.t("doc.cha.scope")} items={d.scope.map((k) => ctx.t(`doc.scope.${k}`))} />,
    <Statement key="valid">
      <p>{ctx.t("doc.cha.validity", { date: ctx.date(d.validUntil, "long") })}</p>
      <p>{ctx.t("doc.cha.responsibility")}</p>
    </Statement>,
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} left={<div className="pr-sign-box"><div className="pr-sign-for">{ctx.t("doc.cha.accepted", { broker: d.broker.name })}</div><div className="pr-sign-area" /><div className="pr-sign-meta">{ctx.t("doc.cha.brokerSign")}</div></div>} />,
  ],
}), "ChaAuthority");
