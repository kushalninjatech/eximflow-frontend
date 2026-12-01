"use client";

// PRN-20 Bank letters: realisation extension, write-off, LC amendment request
import { addressLines, Cell, Grid, KV, Section, SignatureBlock, Statement } from "../blocks";
import { DocHead, makeLayout } from "./shared";

export const BankLetter = makeLayout<"bank-letter">((d, ctx) => {
  const v = d.variant;
  const p = d.params;
  return {
    title: ctx.t(`doc.bankLetter.${v}.title`),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} title={ctx.t(`doc.bankLetter.${v}.title`)} subtitle={ctx.t("kinds.bank-letter")} />
        <div className="pr-block pr-letter-to">
          <span className="pr-cap">{ctx.t("doc.letter.to")}</span>
          <div className="pr-strong">{d.bank.name}</div>
          {addressLines(d.bank.address, ctx).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
        <Grid cols={2}>
          <Cell label={ctx.t("doc.bankLetter.account")}>
            <KV mono>{d.account}</KV>
          </Cell>
          <Cell label={ctx.t(`doc.bankLetter.${v}.ref`)}>
            <KV mono>{d.subjectRef}</KV>
          </Cell>
        </Grid>
        <div className="pr-block pr-letter-subject">{ctx.t(`doc.bankLetter.${v}.subject`, p)}</div>
      </>
    ),
    table:
      v === "lc-amendment" && d.changes
        ? {
            columns: [
              { key: "f", label: ctx.t("doc.bankLetter.field"), width: 26 },
              { key: "from", label: ctx.t("doc.bankLetter.from"), width: 37 },
              { key: "to", label: ctx.t("doc.bankLetter.to"), width: 37 },
            ],
            rows: d.changes.map((c) => ({ f: <span className="pr-desc">{c.field}</span>, from: <span className="pr-muted">{c.from}</span>, to: <span className="pr-strong">{c.to}</span> })),
          }
        : undefined,
    tail: [
      <Statement key="body">
        <p>{ctx.t("doc.letter.salutation")}</p>
        <p>{ctx.t(`doc.bankLetter.${v}.body`, p)}</p>
        <p>{ctx.t(`doc.bankLetter.${v}.reason`, p)}</p>
      </Statement>,
      <Section key="enc" label={ctx.t("doc.bankLetter.enclosures")}>
        <p className="pr-small" style={{ margin: 0 }}>
          {ctx.t(`doc.bankLetter.${v}.enclosures`)}
        </p>
      </Section>,
      <Statement key="close">
        <p>{ctx.t("doc.bankLetter.closing")}</p>
      </Statement>,
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
    ],
  };
}, "BankLetter");
