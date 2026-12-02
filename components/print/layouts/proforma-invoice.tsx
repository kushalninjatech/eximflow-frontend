"use client";

// PRN-02 Proforma invoice
import { BankBlock, Cell, Declarations, Grid, KV, PartyBody, Section, SignatureBlock, TextList } from "../blocks";
import { commercialTotals, DocHead, incotermText, makeLayout, pad, refCells, tradeTable, tradeTotals, transportCells } from "./shared";

export const ProformaInvoice = makeLayout<"proforma-invoice">((d, ctx) => {
  const totals = commercialTotals(d);
  const tail = [tradeTotals(d, totals, ctx, { showAdvance: true })];
  if (d.bank) tail.push(<BankBlock key="bank" bank={d.bank} ctx={ctx} />);
  if (d.lcBeneficiary)
    tail.push(
      <Section key="lc" label={ctx.t("doc.label.lcBeneficiary")}>
        <div className="pr-grid pr-grid-3">
          <Cell label={ctx.t("doc.bank.beneficiary")}>
            <KV>{d.lcBeneficiary.name}</KV>
            <div className="pr-small pr-muted">{d.lcBeneficiary.address}</div>
          </Cell>
          <Cell label={ctx.t("doc.bank.advisingBank")}>
            <KV>{d.lcBeneficiary.advisingBank}</KV>
          </Cell>
          <Cell label={ctx.t("doc.bank.swift")}>
            <KV mono>{d.lcBeneficiary.swift}</KV>
          </Cell>
        </div>
      </Section>,
    );
  if (d.terms?.length) tail.push(<TextList key="terms" label={ctx.t("doc.label.termsConditions")} items={d.terms} />);
  if (d.declarations.length) tail.push(<Declarations key="decl" items={d.declarations} ctx={ctx} />);
  tail.push(
    <SignatureBlock
      key="sign"
      signatory={d.signatory}
      issuer={d.issuer}
      ctx={ctx}
      left={<p className="pr-small pr-muted">{ctx.t("doc.note.proforma", { date: ctx.date(d.validUntil, "long") })}</p>}
    />,
  );
  return {
    title: ctx.t("kinds.proforma-invoice"),
    number: d.number,
    head: (
      <>
        <DocHead d={d} ctx={ctx} />
        <Grid cols={d.consignee ? 3 : 2}>
          <Cell label={ctx.t("doc.label.buyer")}>
            <PartyBody party={d.party} ctx={ctx} />
          </Cell>
          {d.consignee && (
            <Cell label={ctx.t("doc.label.consignee")}>
              <PartyBody party={d.consignee} ctx={ctx} />
            </Cell>
          )}
          <Cell label={ctx.t("doc.label.terms")}>
            <span className="pr-cap" style={{ marginTop: "0.6mm" }}>{ctx.t("doc.label.incoterm")}</span>
            <KV>{incotermText(d)}</KV>
            <span className="pr-cap" style={{ marginTop: "1.6mm" }}>{ctx.t("doc.label.payment")}</span>
            <KV>{d.paymentTerms}</KV>
            <span className="pr-cap" style={{ marginTop: "1.6mm" }}>{ctx.t("doc.label.validUntil")}</span>
            <KV>{ctx.date(d.validUntil)}</KV>
          </Cell>
        </Grid>
        <Grid cols={4}>{pad([...(transportCells(d.transport, ctx, ["mode", "pol", "pod", "final"]) ?? []), ...refCells(d.references, ctx)], 4)}</Grid>
      </>
    ),
    table: tradeTable(d, totals, ctx, { hs: true }),
    tail,
  };
}, "ProformaInvoice");
