"use client";

// PRN-10 Beneficiary certificate
import { Cell, Grid, KV, PartyBody, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout } from "./shared";

export const BeneficiaryCertificate = makeLayout<"beneficiary-certificate">((d, ctx) => ({
  title: ctx.t("kinds.beneficiary-certificate"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} />
      <Grid cols={4}>
        <Cell label={ctx.t("doc.ref.lc")}>
          <KV mono>{d.lcRef.number}</KV>
        </Cell>
        <Cell label={ctx.t("doc.cert.lcDate")}>
          <KV>{ctx.date(d.lcRef.date)}</KV>
        </Cell>
        <Cell label={ctx.t("doc.cert.issuingBank")}>
          <KV>{d.lcRef.bank}</KV>
        </Cell>
        <Cell label={ctx.t("doc.ref.commercialInvoice")}>
          <KV mono>{d.invoiceRef}</KV>
        </Cell>
        <Cell label={ctx.t("doc.cert.applicant")} span="all">
          <PartyBody party={d.applicant} ctx={ctx} compact />
        </Cell>
      </Grid>
    </>
  ),
  tail: [
    <Statement key="intro">
      <p className="pr-strong" style={{ textAlign: "center", fontSize: "11pt", margin: "4mm 0" }}>
        {ctx.t("doc.cert.heading")}
      </p>
      <p>{ctx.t("doc.cert.intro", { company: d.issuer.name, lc: d.lcRef.number })}</p>
    </Statement>,
    <div key="st" className="pr-block">
      <ol className="pr-list" data-testid="declarations" style={{ gap: "2.4mm" }}>
        {d.statements.map((s) => (
          <li key={s.code} className="pr-statement">
            <span>{ctx.t(`doc.cert.${s.code}`, s.params)}</span>
          </li>
        ))}
      </ol>
    </div>,
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
  ],
}), "BeneficiaryCertificate");
