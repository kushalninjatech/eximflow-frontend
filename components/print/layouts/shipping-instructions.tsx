"use client";

// PRN-06 Shipping instructions
import { Cell, Declarations, Grid, KV, PartyBody, Section, SignatureBlock, TextList } from "../blocks";
import { sum } from "@/lib/print/decimal";
import { DocHead, makeLayout, Num, transportCells } from "./shared";

export const ShippingInstructions = makeLayout<"shipping-instructions">((d, ctx) => ({
  title: ctx.t("kinds.shipping-instructions"),
  number: d.number,
  head: (
    <>
      <DocHead d={d} ctx={ctx} subtitle={ctx.t("doc.si.subtitle", { carrier: d.carrier })} />
      <Grid cols={2}>
        <Cell label={ctx.t("doc.label.shipper")}>
          <PartyBody party={d.shipper} ctx={ctx} />
        </Cell>
        <Cell label={ctx.t("doc.si.blInstructions")}>
          <div className="pr-grid pr-grid-2" style={{ border: 0 }}>
            <Cell label={ctx.t("doc.si.blType")}>
              <KV>{ctx.t(`doc.si.bl.${d.blType}`)}</KV>
            </Cell>
            <Cell label={ctx.t("doc.si.originals")}>
              <KV>{ctx.t("doc.si.originalsCopies", { originals: d.originals, copies: d.copies })}</KV>
            </Cell>
            <Cell label={ctx.t("doc.si.freight")}>
              <KV>{ctx.t(`doc.si.freight${d.freight === "prepaid" ? "Prepaid" : "Collect"}`)}</KV>
            </Cell>
            <Cell label={ctx.t("doc.si.payableAt")}>
              <KV>{d.freightPayableAt}</KV>
            </Cell>
          </div>
        </Cell>
        <Cell label={ctx.t("doc.label.consignee")}>
          <PartyBody party={d.consignee} ctx={ctx} />
        </Cell>
        <Cell label={ctx.t("doc.label.notify")}>
          <PartyBody party={d.notify} ctx={ctx} />
        </Cell>
      </Grid>
      <Grid cols={4}>{transportCells(d.transport, ctx, ["booking", "vessel", "pol", "pod"])}</Grid>
    </>
  ),
  table: {
    columns: [
      { key: "marks", label: ctx.t("doc.label.marks"), width: 22 },
      { key: "desc", label: ctx.t("doc.si.goods"), width: 50 },
      { key: "gross", label: ctx.t("doc.col.grossKg"), width: 14, align: "end" },
      { key: "cbm", label: ctx.t("doc.col.cbm"), width: 14, align: "end" },
    ],
    rows: [
      {
        marks: <div className="pr-pre pr-mono pr-small">{d.marks}</div>,
        desc: (
          <>
            <div className="pr-desc">{d.totalPackages}</div>
            <div className="pr-pre">{d.goodsDescription.join("\n")}</div>
            <div className="pr-detail">
              {ctx.t("doc.si.hs")} <span className="pr-mono">{d.hs.join(", ")}</span>
            </div>
          </>
        ),
        gross: <Num>{ctx.kg(sum(d.containers.map((c) => c.grossKg ?? "0")))}</Num>,
        cbm: <Num>{ctx.num(sum(d.containers.map((c) => c.cbm ?? "0")), 3)}</Num>,
      },
    ],
  },
  tail: [
    <Section key="ctr" label={ctx.t("doc.label.containers")}>
      <table className="pr-table">
        <thead>
          <tr>
            <th>{ctx.t("doc.col.container")}</th>
            <th>{ctx.t("doc.col.type")}</th>
            <th>{ctx.t("doc.col.seal")}</th>
            <th className="pr-end">{ctx.t("doc.col.packages")}</th>
            <th className="pr-end">{ctx.t("doc.col.grossKg")}</th>
            <th className="pr-end">{ctx.t("doc.col.cbm")}</th>
          </tr>
        </thead>
        <tbody>
          {d.containers.map((c) => (
            <tr key={c.number}>
              <td>
                <span className="pr-mono pr-strong">{c.number}</span>
              </td>
              <td>{c.type}</td>
              <td>
                <span className="pr-mono">{c.seal}</span>
              </td>
              <td className="pr-end">
                <Num>{c.packages}</Num>
              </td>
              <td className="pr-end">
                <Num>{ctx.kg(c.grossKg ?? "0")}</Num>
              </td>
              <td className="pr-end">
                <Num>{ctx.num(c.cbm ?? "0", 3)}</Num>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>,
    ...(d.specialInstructions?.length ? [<TextList key="si" label={ctx.t("doc.si.special")} items={d.specialInstructions} />] : []),
    ...(d.declarations.length ? [<Declarations key="decl" items={d.declarations} ctx={ctx} />] : []),
    <SignatureBlock key="sign" signatory={d.signatory} issuer={d.issuer} ctx={ctx} left={<p className="pr-small pr-muted">{ctx.t("doc.si.note")}</p>} />,
  ],
}), "ShippingInstructions");
