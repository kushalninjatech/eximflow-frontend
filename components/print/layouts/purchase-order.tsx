"use client";

// PRN-03 Purchase order
import { Cell, Declarations, Grid, KV, PartyBody, SignatureBlock, TextList } from "../blocks";
import { commercialTotals, DocHead, incotermText, makeLayout, pad, refCells, tradeTable, tradeTotals } from "./shared";

export const PurchaseOrder = makeLayout<"purchase-order">((d, ctx) => {
  const totals = commercialTotals(d);
  return {
    title: ctx.t("kinds.purchase-order"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} />
        <Grid cols={2}>
          <Cell label={ctx.t("doc.label.supplier")}>
            <PartyBody party={d.party} ctx={ctx} />
          </Cell>
          <Cell label={ctx.t("doc.label.deliverTo")}>
            <PartyBody party={d.deliverTo} ctx={ctx} />
          </Cell>
        </Grid>
        <Grid cols={4}>
          {pad(
            [
              <Cell key="dd" label={ctx.t("doc.label.deliveryDate")}>
                <KV>{ctx.date(d.deliveryDate, "long")}</KV>
              </Cell>,
              <Cell key="inc" label={ctx.t("doc.label.incoterm")}>
                <KV>{incotermText(d)}</KV>
              </Cell>,
              <Cell key="pay" label={ctx.t("doc.label.payment")}>
                <KV>{d.paymentTerms}</KV>
              </Cell>,
              <Cell key="q" label={ctx.t("doc.ref.supplierQuote")}>
                <KV mono>{d.quoteRef}</KV>
              </Cell>,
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
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} left={<p className="pr-small pr-muted">{ctx.t("doc.note.purchaseOrder", { number: d.number })}</p>} />,
    ],
  };
}, "PurchaseOrder");
