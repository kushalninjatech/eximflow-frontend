"use client";

// PRN-17 Certificate of analysis
import { Cell, Grid, KV, PartyBody, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout } from "./shared";

export const CertificateOfAnalysis = makeLayout<"certificate-of-analysis">((d, ctx) => {
  const allPass = d.tests.every((x) => x.pass);
  return {
    title: ctx.t("kinds.certificate-of-analysis"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} />
        <Grid cols={4}>
          <Cell label={ctx.t("doc.label.buyer")} span={2}>
            <PartyBody party={d.buyer} ctx={ctx} compact />
          </Cell>
          <Cell label={ctx.t("doc.coa.product")} span={2}>
            <KV>{d.product}</KV>
            <div className="pr-small pr-muted">{d.grade}</div>
          </Cell>
          <Cell label={ctx.t("doc.col.batch")}>
            <KV mono>{d.batch}</KV>
          </Cell>
          <Cell label={ctx.t("doc.col.quantity")}>
            <KV>
              <span className="pr-num">{ctx.qty(d.quantity)}</span>
            </KV>
          </Cell>
          <Cell label={ctx.t("doc.coa.manufactured")}>
            <KV>{ctx.date(d.manufactured)}</KV>
          </Cell>
          <Cell label={ctx.t("doc.coa.expiry")}>
            <KV>{ctx.date(d.expiry)}</KV>
          </Cell>
        </Grid>
      </>
    ),
    table: {
      columns: [
        { key: "p", label: ctx.t("doc.coa.parameter"), width: 24 },
        { key: "m", label: ctx.t("doc.coa.method"), width: 16 },
        { key: "u", label: ctx.t("doc.coa.unit"), width: 13 },
        { key: "s", label: ctx.t("doc.coa.spec"), width: 19, align: "end" },
        { key: "r", label: ctx.t("doc.coa.result"), width: 15, align: "end" },
        { key: "ok", label: ctx.t("doc.coa.verdict"), width: 13, align: "center" },
      ],
      rows: d.tests.map((x) => ({
        p: <span className="pr-desc">{x.parameter}</span>,
        m: <span className="pr-small pr-muted">{x.method}</span>,
        u: <span style={{ whiteSpace: "nowrap" }}>{x.unit}</span>,
        s: <span className="pr-num">{x.spec}</span>,
        r: <span className="pr-num pr-strong">{x.result}</span>,
        ok: <span className={x.pass ? "pr-pass" : "pr-fail"}>{ctx.t(x.pass ? "doc.coa.pass" : "doc.coa.fail")}</span>,
      })),
    },
    tail: [
      <Statement key="st">
        <p>
          <span className="pr-stamp">{ctx.t(allPass ? "doc.coa.conforms" : "doc.coa.deviates")}</span>
        </p>
        <p>{ctx.t(allPass ? "doc.coa.statement" : "doc.coa.statementFail", { batch: d.batch })}</p>
      </Statement>,
      <SignatureBlock
        key="sign"
        signatory={d.signatory}
        issuer={d.issuer}
        ctx={ctx}
        left={
          <div className="pr-sign-box">
            <div className="pr-sign-for">{ctx.t("doc.coa.analyst")}</div>
            <div className="pr-sign-area" />
            <div className="pr-sign-name">{d.analyst}</div>
            <div className="pr-sign-meta">{ctx.t("doc.coa.qc")}</div>
          </div>
        }
        label={ctx.t("doc.coa.approved")}
      />,
    ],
  };
}, "CertificateOfAnalysis");
