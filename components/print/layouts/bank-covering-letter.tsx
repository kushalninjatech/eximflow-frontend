"use client";

// PRN-09 Bank covering letter / collection instruction
import { addressLines, Cell, Grid, KV, Section, SignatureBlock, Statement, TextList } from "../blocks";
import { DocHead, makeLayout, Num } from "./shared";

export const BankCoveringLetter = makeLayout<"bank-covering-letter">((d, ctx) => {
  const route = ctx.t(`doc.collection.${d.collection}`);
  const totalOriginals = d.documents.reduce((s, x) => s + x.originals, 0);
  const totalCopies = d.documents.reduce((s, x) => s + x.copies, 0);
  const docName = (n: string) => (ctx.has(`doc.docs.${n}`) ? ctx.t(`doc.docs.${n}`) : n);
  return {
    title: ctx.t("kinds.bank-covering-letter"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} subtitle={route} />
        <div className="pr-block pr-letter-to">
          <span className="pr-cap">{ctx.t("doc.letter.to")}</span>
          <div className="pr-strong">{d.bank.name}</div>
          {addressLines(d.bank.address, ctx).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
        <div className="pr-block pr-letter-subject">{ctx.t("doc.cover.subject", { route, invoice: d.invoiceRef, amount: `${d.currency} ${ctx.amount(d.amount, d.currency)}` })}</div>
        <Statement>
          <p>{ctx.t("doc.letter.salutation")}</p>
          <p>{ctx.t(d.collection === "lc" ? "doc.cover.bodyLc" : "doc.cover.bodyCollection", { route, lc: d.lcRef ?? "" })}</p>
        </Statement>
        <Grid cols={4}>
          <Cell label={ctx.t("doc.boe.drawee")} span={2}>
            <div className="pr-party-name">{d.drawee.name}</div>
            <div className="pr-small">{addressLines(d.drawee.address, ctx).join(", ")}</div>
          </Cell>
          <Cell label={ctx.t("doc.label.amount")}>
            <KV>
              <Num>
                {d.currency} {ctx.amount(d.amount, d.currency)}
              </Num>
            </KV>
          </Cell>
          <Cell label={ctx.t("doc.boe.tenor")}>
            <KV>{d.tenor}</KV>
          </Cell>
          {d.collectingBank && (
            <Cell label={ctx.t("doc.cover.collectingBank")} span={2}>
              <KV>{d.collectingBank.name}</KV>
              <div className="pr-small pr-muted">
                <span className="pr-mono">{d.collectingBank.swift}</span> · {d.collectingBank.address}
              </div>
            </Cell>
          )}
          <Cell label={ctx.t("doc.ref.commercialInvoice")}>
            <KV mono>{d.invoiceRef}</KV>
          </Cell>
          <Cell label={ctx.t(d.lcRef ? "doc.ref.lc" : "doc.cover.creditAccount")}>
            <KV mono>{d.lcRef ?? d.account}</KV>
          </Cell>
          {!d.collectingBank && (
            <>
              <div className="pr-cell" />
              <div className="pr-cell" />
            </>
          )}
        </Grid>
      </>
    ),
    table: {
      columns: [
        { key: "n", label: "#", width: 6, align: "center" },
        { key: "doc", label: ctx.t("doc.cover.document"), width: 64 },
        { key: "orig", label: ctx.t("doc.cover.originals"), width: 15, align: "end" },
        { key: "copies", label: ctx.t("doc.cover.copies"), width: 15, align: "end" },
      ],
      rows: d.documents.map((x, i) => ({
        n: <Num>{i + 1}</Num>,
        doc: <span className="pr-desc">{docName(x.name)}</span>,
        orig: <Num>{x.originals}</Num>,
        copies: <Num>{x.copies}</Num>,
      })),
      footer: { doc: ctx.t("doc.cover.totalDocs", { count: d.documents.length }), orig: <Num>{totalOriginals}</Num>, copies: <Num>{totalCopies}</Num> },
    },
    tail: [
      <TextList key="instr" label={ctx.t("doc.cover.instructions")} items={[...d.instructions.map((k) => ctx.t(`doc.instr.${k}`)), ctx.t(`doc.instr.charges-${d.chargesAbroad}`), ctx.t("doc.instr.credit", { account: d.account })]} />,
      <Section key="ucp" label={ctx.t("doc.cover.rules")}>
        <p className="pr-small pr-muted" style={{ margin: 0 }}>
          {ctx.t(d.collection === "lc" ? "doc.cover.ucp" : "doc.cover.urc")}
        </p>
      </Section>,
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} />,
    ],
  };
}, "BankCoveringLetter");
