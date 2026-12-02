"use client";

// Grid editor — reference implementation: quotation / sales-order lines with an in-cell product picker.
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/toast";
import { addDecimals, formatDecimal, minorUnits, mulDecimals, sumDecimals } from "../decimal";
import { GridEditor } from "../grid/grid-editor";
import { allErrors, isBlankRow, lineAmount, type GridColumn, type GridRow, type PickerOption } from "../grid/model";
import { usePatternsT } from "../i18n";

export interface Line extends GridRow {
  product: string | null;
  description: string;
  hs_code: string;
  quantity: string;
  unit: string;
  unit_price: string;
  discount_pct: string;
}

export const DEMO_PRODUCTS = [
  { sku: "PVA-1788", name: "Polyvinyl alcohol 17-88, granules", hs: "390530", unit: "MT", price: "1450.00" },
  { sku: "TIO2-R902", name: "Titanium dioxide rutile R-902", hs: "320611", unit: "MT", price: "2875.50" },
  { sku: "CA-STEAR", name: "Calcium stearate, powder", hs: "291570", unit: "KG", price: "1.92" },
  { sku: "EPX-128", name: "Epoxy resin E-128, drums 220 kg", hs: "390730", unit: "DRUM", price: "498.00" },
  { sku: "SLS-92", name: "Sodium lauryl sulphate 92% needles", hs: "340211", unit: "MT", price: "1310.00" },
  { sku: "GUAR-5K", name: "Guar gum powder 5000 cps", hs: "130232", unit: "BAG", price: "64.75" },
];

const UNITS = [
  { value: "MT", label: "MT" },
  { value: "KG", label: "KG" },
  { value: "DRUM", label: "Drums" },
  { value: "BAG", label: "Bags" },
];

let n = 0;
export const blankLine = (): Line => ({ id: `ln_${Date.now()}_${n++}`, product: null, description: "", hs_code: "", quantity: "", unit: "", unit_price: "", discount_pct: "" });

const seedLines = (): Line[] =>
  [
  { ...blankLine(), product: "PVA-1788", description: DEMO_PRODUCTS[0].name, hs_code: "390530", quantity: "18.400", unit: "MT", unit_price: "1450.00", discount_pct: "" },
  { ...blankLine(), product: "TIO2-R902", description: DEMO_PRODUCTS[1].name, hs_code: "320611", quantity: "4.000", unit: "MT", unit_price: "2875.50", discount_pct: "2.5" },
  { ...blankLine(), product: "EPX-128", description: DEMO_PRODUCTS[3].name, hs_code: "390730", quantity: "80", unit: "DRUM", unit_price: "498.00", discount_pct: "" },
  { ...blankLine(), product: null, description: "Pallet wrapping and marking", hs_code: "", quantity: "1", unit: "", unit_price: "120.00", discount_pct: "" },
  ].map((l, i) => ({ ...l, id: `ln_seed_${i + 1}` })); // stable ids: the same on the server and in the browser

const CURRENCY = "USD";

function lineNet(l: Line): string | null {
  const gross = lineAmount(l.quantity, l.unit_price, CURRENCY);
  if (gross === null) return null;
  if (!l.discount_pct) return gross;
  const disc = mulDecimals(gross, l.discount_pct, 6);
  const less = disc ? mulDecimals(disc, "0.01", minorUnits(CURRENCY)) : "0";
  return addDecimals(gross, `-${less}`.replace("--", ""), minorUnits(CURRENCY));
}

export function useLineColumns(): GridColumn<Line>[] {
  const t = usePatternsT();
  const toast = useToast();
  return useMemo<GridColumn<Line>[]>(
    () => [
      {
        key: "product",
        header: t("gridDemo.product"),
        type: "picker",
        width: 170,
        placeholder: t("gridDemo.pickProduct"),
        aliases: ["sku", "item", "code", "product code", "artikel"],
        picker: {
          search: async (q) =>
            DEMO_PRODUCTS.filter((p) => `${p.sku} ${p.name} ${p.hs}`.toLowerCase().includes(q.toLowerCase())).map<PickerOption>((p) => ({ value: p.sku, label: `${p.sku} · ${p.name}`, hint: `HS ${p.hs} · ${p.price} USD/${p.unit}`, data: p })),
          onPick: (_row, o) => {
            const p = o.data as (typeof DEMO_PRODUCTS)[number];
            return { product: p.sku, description: p.name, hs_code: p.hs, unit: p.unit, unit_price: p.price };
          },
          resolve: (text) => {
            const p = DEMO_PRODUCTS.find((x) => x.sku.toLowerCase() === text.trim().toLowerCase());
            return p ? { value: p.sku, label: p.sku, data: p } : null;
          },
          display: (row) => row.product ?? "",
          createLabel: (q) => t("gridDemo.createProduct", { name: q }),
          onCreate: (q) => toast(t("gridDemo.creating", { name: q }), { tone: "info" }),
        },
      },
      { key: "description", header: t("gridDemo.description"), type: "text", width: 230, required: true, aliases: ["desc", "item description", "goods"] },
      { key: "hs_code", header: t("gridDemo.hs"), type: "text", width: 100, aliases: ["hs", "hs code", "hsn", "tariff"], validate: (v) => (/^\d{6,10}$/.test(v.replace(/\./g, "")) ? null : t("gridDemo.hsInvalid")) },
      { key: "quantity", header: t("gridDemo.qty"), type: "decimal", scale: 3, width: 104, required: true, min: "0.001", aliases: ["qty", "quantity", "menge", "cantidad"], total: true },
      { key: "unit", header: t("gridDemo.unit"), type: "select", options: UNITS, width: 84, aliases: ["uom", "unit"] },
      { key: "unit_price", header: t("gridDemo.price", { currency: CURRENCY }), type: "money", currency: () => CURRENCY, width: 124, required: true, aliases: ["price", "rate", "unit price", "preis"] },
      { key: "discount_pct", header: t("gridDemo.discount"), type: "decimal", scale: 2, width: 88, unit: "%", aliases: ["disc", "discount"], validate: (v) => (Number(v) > 100 ? t("gridDemo.discountMax") : null) },
      { key: "amount", header: t("gridDemo.amount", { currency: CURRENCY }), type: "computed", scale: 2, width: 130, compute: lineNet },
    ],
    [t, toast],
  );
}

export function lineTotals(t: ReturnType<typeof usePatternsT>, rows: Line[]) {
  const byUnit = new Map<string, string[]>();
  for (const r of rows) if (r.quantity && r.unit) byUnit.set(r.unit, [...(byUnit.get(r.unit) ?? []), r.quantity]);
  const qty = [...byUnit.entries()].map(([u, list]) => `${formatDecimal(sumDecimals(list), { scale: u === "MT" ? 3 : 0 })} ${UNITS.find((x) => x.value === u)?.label ?? u}`).join(" · ");
  const gross = sumDecimals(rows.map((r) => lineAmount(r.quantity, r.unit_price, CURRENCY)), 2);
  const net = sumDecimals(rows.map(lineNet), 2);
  const discount = addDecimals(gross, `-${net}`, 2);
  return [
    ...(qty ? [{ label: t("gridDemo.totalQty"), value: qty }] : []),
    ...(discount !== "0.00" ? [{ label: t("gridDemo.discounts"), value: `−${formatDecimal(discount, { scale: 2 })}` }] : []),
    { label: t("gridDemo.subtotal"), value: `${formatDecimal(net, { scale: 2 })} ${CURRENCY}`, emphasis: true },
  ];
}

/** Lines tab content (also used inside the record demo). */
export function DemoLines({ embedded, readOnly }: { embedded?: boolean; readOnly?: boolean }) {
  const t = usePatternsT();
  const toast = useToast();
  const columns = useLineColumns();
  const [lines, setLines] = useState<Line[]>(seedLines);
  const [saved, setSaved] = useState<Line[]>(lines);
  const dirty = lines !== saved;
  const errors = allErrors(
    lines.filter((l) => !isBlankRow(l, columns)),
    columns,
    { required: () => "", number: "", wholeNumber: "", decimals: () => "", min: () => "", choose: "", pick: "" },
  ).length;

  return (
    <div className={cn("flex flex-col gap-3", !embedded && "")}>
      <GridEditor label={t("gridDemo.label")} columns={columns} rows={lines} onChange={setLines} newRow={blankLine} totals={(r) => lineTotals(t, r)} rowNoun={t("grid.line")} readOnly={readOnly} />
      {!readOnly && (
        <div className="flex items-center justify-end gap-2">
          {dirty && <span className="text-[12.5px] text-ink-4">{t("gridDemo.unsaved")}</span>}
          <button
            type="button"
            disabled={!dirty}
            onClick={() => {
              setLines(lines.filter((l) => !isBlankRow(l, columns)));
              setSaved(lines);
              toast(t("gridDemo.saved"));
            }}
            className="h-9 rounded-control px-3 text-[13px] text-ink-3 hover:bg-hover disabled:opacity-40 max-md:h-11 pointer-coarse:h-11"
          >
            {t("gridDemo.discard")}
          </button>
          <button
            type="button"
            disabled={!dirty || errors > 0}
            title={errors > 0 ? t("gridDemo.fixFirst", { count: errors }) : undefined}
            onClick={() => {
              const clean = lines.filter((l) => !isBlankRow(l, columns));
              setLines(clean);
              setSaved(clean);
              toast(t("gridDemo.saved"));
            }}
            className="h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-40 max-md:h-11 pointer-coarse:h-11"
          >
            {t("gridDemo.save")}
          </button>
        </div>
      )}
    </div>
  );
}

export function GridDemo() {
  const t = usePatternsT();
  return (
    <div data-screen="W-GRID" className="flex flex-col gap-4 px-4 py-5 md:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[20px] font-semibold">{t("gridDemo.title")}</h1>
        <p className="m-0 max-w-2xl text-[13.5px] text-ink-3">{t("gridDemo.intro")}</p>
      </div>
      <DemoLines />
      <details className="rounded-card border border-hairline bg-subtle px-4 py-3 text-[13px]">
        <summary className="cursor-pointer font-medium">{t("gridDemo.trySample")}</summary>
        <p className="mb-2 mt-2 text-ink-3">{t("gridDemo.sampleHint")}</p>
        <pre className="mono m-0 overflow-auto rounded-control bg-panel p-3 text-[12px] text-ink-2">{"SKU\tDescription\tQty\tUOM\tPrice\nSLS-92\tSodium lauryl sulphate 92%\t12.5\tMT\t1,310.00\nGUAR-5K\tGuar gum 5000 cps\t400\tBAG\t64.75\nXYZ-1\tUnknown item\t3\tKG\t9,5"}</pre>
      </details>
    </div>
  );
}
