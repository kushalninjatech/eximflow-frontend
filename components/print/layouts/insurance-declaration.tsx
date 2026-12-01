"use client";

// PRN-16 Insurance declaration under an open policy
import { mul, minorUnits, round, add } from "@/lib/print/decimal";
import { addressLines, Cell, Grid, KV, SignatureBlock, Statement, TextList } from "../blocks";
import { DocHead, makeLayout, Num, transportCells } from "./shared";

export const InsuranceDeclaration = makeLayout<"insurance-declaration">((d, ctx) => {
  const cur = d.invoiceValue.currency;
  const sumInsured = round(mul(d.invoiceValue.amount, add("1", mul(d.uplift, "0.01"))), minorUnits(cur));
  return {
    title: ctx.t("kinds.insurance-declaration"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} subtitle={ctx.t("doc.ins.subtitle", { policy: d.policyNumber })} />
        <div className="pr-block pr-letter-to">
          <span className="pr-cap">{ctx.t("doc.ins.insurer")}</span>
          <div className="pr-strong">{d.insurer.name}</div>
          <div>{addressLines(d.insurer.address, ctx).join(", ")}</div>
        </div>
        <Grid cols={4}>
          <Cell label={ctx.t("doc.ins.policy")}>
            <KV mono>{d.policyNumber}</KV>
          </Cell>
          <Cell label={ctx.t("doc.ins.declaration")}>
            <KV mono>{d.declarationNumber}</KV>
          </Cell>
          <Cell label={ctx.t("doc.ins.insured")} span={2}>
            <KV>{d.insured}</KV>
          </Cell>
        </Grid>
      </>
    ),
    tail: [
      <Grid key="tr" cols={4}>
        {transportCells(d.transport, ctx, ["mode", "vessel", "pol", "pod", "etd", "bl", "final", "carrier"])}
      </Grid>,
      <Grid key="subj" cols={4}>
        <Cell label={ctx.t("doc.ins.subject")} span={2}>
          <KV>{d.subject}</KV>
          <div className="pr-small pr-muted">{d.packages}</div>
        </Cell>
        <Cell label={ctx.t("doc.ins.invoiceValue")}>
          <KV>
            <Num>
              {ctx.amount(d.invoiceValue.amount, cur)} {cur}
            </Num>
          </KV>
        </Cell>
        <Cell label={ctx.t("doc.ins.sumInsured", { uplift: d.uplift })}>
          <div className="pr-kv pr-strong" style={{ fontSize: "10pt" }}>
            <Num testId="grand-total">
              {ctx.amount(sumInsured, cur)} {cur}
            </Num>
          </div>
        </Cell>
        <Cell label={ctx.t("doc.label.amountInWords")} span="all">
          <div className="pr-words" data-testid="amount-in-words">
            {ctx.words(sumInsured, cur)}
          </div>
        </Cell>
      </Grid>,
      <TextList key="cl" label={ctx.t("doc.ins.clauses")} items={d.clauses} />,
      <Grid key="claims" cols={1}>
        <Cell label={ctx.t("doc.ins.claimsPayable")}>
          <KV>{d.claimsPayableAt}</KV>
        </Cell>
      </Grid>,
      <Statement key="st">
        <p className="pr-small">{ctx.t("doc.ins.statement", { policy: d.policyNumber })}</p>
      </Statement>,
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
    ],
  };
}, "InsuranceDeclaration");
