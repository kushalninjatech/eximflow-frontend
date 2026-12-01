"use client";

// PRN-01 Quotation
import { Cell, Declarations, Grid, KV, PartyBody, SignatureBlock, TextList } from "../blocks";
import { commercialTotals, DocHead, incotermText, makeLayout, pad, refCells, tradeTable, tradeTotals, transportCells } from "./shared";

export const Quotation = makeLayout<"quotation">((d, ctx) => {
  const totals = commercialTotals(d);
  return {
    title: ctx.t("kinds.quotation"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} />
        <Grid cols={3}>
          <Cell label={ctx.t("doc.label.preparedFor")} span={2}>
            <PartyBody party={d.party} ctx={ctx} />
          </Cell>
          <Cell label={ctx.t("doc.label.validUntil")}>
            <KV>{ctx.date(d.validUntil, "long")}</KV>
          </Cell>
        </Grid>
        <Grid cols={4}>
          {pad(
            [
              <Cell key="inc" label={ctx.t("doc.label.incoterm")}>
                <KV>{incotermText(d)}</KV>
              </Cell>,
              <Cell key="pay" label={ctx.t("doc.label.payment")}>
                <KV>{d.paymentTerms}</KV>
              </Cell>,
              <Cell key="lead" label={ctx.t("doc.label.leadTime")}>
                <KV>{d.leadTime}</KV>
              </Cell>,
              ...(transportCells(d.transport, ctx, ["pol", "pod"]) ?? []),
              ...refCells(d.references, ctx),
            ],
            4,
          )}
        </Grid>
      </>
    ),
    table: tradeTable(d, totals, ctx, { hs: true }),
    tail: [
      tradeTotals(d, totals, ctx),
      ...(d.terms?.length ? [<TextList key="terms" label={ctx.t("doc.label.termsConditions")} items={d.terms} />] : []),
      ...(d.declarations.length ? [<Declarations key="decl" items={d.declarations} ctx={ctx} />] : []),
      <SignatureBlock
        key="sign"
        signatory={d.signatory}
        issuer={d.issuer}
        ctx={ctx}
        left={<p className="pr-small pr-muted">{ctx.t("doc.note.quotation", { date: ctx.date(d.validUntil, "long") })}</p>}
      />,
    ],
  };
}, "Quotation");
