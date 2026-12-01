"use client";

// PRN-08 Bill of exchange
import { addressLines, Cell, Grid, KV, SignatureBlock } from "../blocks";
import { DocHead, makeLayout, Num } from "./shared";

export const BillOfExchange = makeLayout<"bill-of-exchange">((d, ctx) => {
  const tenor = ctx.t(`doc.tenor.${d.tenor.kind}`, { days: d.tenor.days ?? 0 });
  const copyKey = d.copy === "first" ? "doc.boe.first" : "doc.boe.second";
  return {
    title: ctx.t("kinds.bill-of-exchange"),
    number: d.number,
    head: <DocHead d={d} ctx={ctx} subtitle={ctx.t(copyKey)} />,
    tail: [
      <div key="boe" className="pr-block" style={{ paddingTop: "6mm" }}>
        <div className="pr-boe">
          <div className="pr-boe-head">
            <div>
              <span className="pr-cap">{ctx.t("doc.boe.exchangeFor")}</span>
              <div className="pr-boe-amt pr-num" data-testid="grand-total">
                {d.currency} {ctx.amount(d.amount, d.currency)}
              </div>
            </div>
            <div className="pr-end">
              <span className="pr-cap">{ctx.t("doc.sign.placeDateLabel")}</span>
              <div className="pr-strong">
                {d.signatory.place}, {ctx.date(d.date, "long")}
              </div>
            </div>
          </div>
          <div className="pr-boe-body">
            {ctx.t("doc.boe.body", {
              tenor,
              copy: ctx.t(d.copy === "first" ? "doc.boe.firstOf" : "doc.boe.secondOf"),
              payee: d.payee,
              amount: `${d.currency} ${ctx.amount(d.amount, d.currency)}`,
            })}{" "}
            <span className="pr-boe-fill" data-testid="amount-in-words">
              {ctx.words(d.amount, d.currency, d.wordsSystem)}
            </span>
            {". "}
            {ctx.t("doc.boe.value")}
            {d.lcRef && <> {ctx.t("doc.boe.drawnUnder", { lc: d.lcRef.number, date: ctx.date(d.lcRef.date), bank: d.lcRef.bank })}</>}
            {" "}
            {ctx.t("doc.boe.invoice", { invoice: d.invoiceRef })}
          </div>
        </div>
      </div>,
      <Grid key="parties" cols={2}>
        <Cell label={ctx.t("doc.boe.drawee")}>
          <div className="pr-party-name">{d.drawee.name}</div>
          <div className="pr-party-lines">{addressLines(d.drawee.address, ctx).join(", ")}</div>
        </Cell>
        <Cell label={ctx.t("doc.boe.tenor")}>
          <KV>{tenor}</KV>
        </Cell>
      </Grid>,
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} label={ctx.t("doc.boe.drawer", { company: d.issuer.name })} />,
      <div key="num" className="pr-block pr-small pr-muted">
        <Num>{ctx.t("doc.boe.footnote")}</Num>
      </div>,
    ],
  };
}, "BillOfExchange");
