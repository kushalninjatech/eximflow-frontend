"use client";

// PRN-18 Customs invoice / value declaration
import { Cell, Declarations, Grid, KV, PartyBody, Section, SignatureBlock } from "../blocks";
import { commercialTotals, DocHead, incotermText, makeLayout, pad, refCells, tradeTable, tradeTotals, transportCells } from "./shared";

function Check({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <li>
      <span className="pr-box" aria-hidden="true">
        {on ? "✓" : ""}
      </span>
      <span>{children}</span>
    </li>
  );
}

export const CustomsInvoice = makeLayout<"customs-invoice">((d, ctx) => {
  const totals = commercialTotals(d);
  const yesNo = (v: boolean) => ctx.t(v ? "doc.yes" : "doc.no");
  return {
    title: ctx.t(d.variant === "CA" ? "doc.customs.titleCA" : "kinds.customs-invoice"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} title={ctx.t(d.variant === "CA" ? "doc.customs.titleCA" : "kinds.customs-invoice")} subtitle={ctx.t("doc.customs.subtitle", { country: ctx.country(d.countryOfDestination) })} />
        <Grid cols={3}>
          <Cell label={ctx.t("doc.label.vendor")}>
            <PartyBody party={d.issuer} ctx={ctx} compact />
          </Cell>
          <Cell label={ctx.t("doc.label.purchaser")}>
            <PartyBody party={d.party} ctx={ctx} compact />
          </Cell>
          <Cell label={ctx.t("doc.label.consignee")}>
            <PartyBody party={d.consignee} ctx={ctx} compact />
          </Cell>
        </Grid>
        <Grid cols={4}>
          {pad(
            [
              <Cell key="coo" label={ctx.t("doc.label.countryOfOrigin")}>
                <KV>{ctx.country(d.countryOfOrigin)}</KV>
              </Cell>,
              <Cell key="cod" label={ctx.t("doc.label.countryOfDestination")}>
                <KV>{ctx.country(d.countryOfDestination)}</KV>
              </Cell>,
              <Cell key="inc" label={ctx.t("doc.label.incoterm")}>
                <KV>{incotermText(d)}</KV>
              </Cell>,
              <Cell key="cur" label={ctx.t("doc.label.currency")}>
                <KV mono>{d.currency}</KV>
              </Cell>,
              <Cell key="ci" label={ctx.t("doc.ref.commercialInvoice")}>
                <KV mono>{d.originalInvoice}</KV>
              </Cell>,
              <Cell key="pay" label={ctx.t("doc.label.payment")}>
                <KV>{d.paymentTerms}</KV>
              </Cell>,
              ...(transportCells(d.transport, ctx, ["mode", "pol", "pod"]) ?? []),
              ...refCells(d.references, ctx),
            ],
            4,
          )}
        </Grid>
      </>
    ),
    table: tradeTable(d, totals, ctx, { hs: true, origin: true }),
    tail: [
      tradeTotals(d, totals, ctx),
      <Section key="val" label={ctx.t("doc.customs.valuation")}>
        <div className="pr-grid pr-grid-2">
          <Cell label={ctx.t("doc.customs.relatedParties")}>
            <KV>{yesNo(d.relatedParties)}</KV>
          </Cell>
          <Cell label={ctx.t("doc.customs.includedInPrice")}>
            <ul className="pr-checks pr-small">
              <Check on={d.includes.transport}>{ctx.t("doc.customs.transport")}</Check>
              <Check on={d.includes.insurance}>{ctx.t("doc.customs.insurance")}</Check>
              <Check on={d.includes.commissions}>{ctx.t("doc.customs.commissions")}</Check>
              <Check on={d.includes.royalties}>{ctx.t("doc.customs.royalties")}</Check>
            </ul>
          </Cell>
        </div>
      </Section>,
      ...(d.declarations.length ? [<Declarations key="decl" items={d.declarations} ctx={ctx} />] : []),
      <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} left={<p className="pr-small pr-muted">{ctx.t("doc.customs.certify")}</p>} />,
    ],
  };
}, "CustomsInvoice");
