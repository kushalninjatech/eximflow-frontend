import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ALL_SAMPLES, findSample } from "@/lib/print/samples";
import { docContext } from "@/lib/print/i18n";
import { registryEntry } from "@/lib/print/registry";
import { commercialTotals } from "@/lib/print/totals";
import type { CommercialInvoiceData, LabelsData } from "@/lib/print/types";
import { estimateHeights, paginateFlow } from "../paged";
import { PrintDocument } from "../print-document";

/** Elements on printed sheets only (the off-screen measuring copy is skipped). */
function onSheets(testId: string): string[] {
  return screen
    .getAllByTestId(testId)
    .filter((n) => n.closest("article.pr-sheet"))
    .map((n) => n.textContent ?? "");
}

describe("every sample renders with its layout", () => {
  it.each(ALL_SAMPLES.map((s) => [s.data.kind, s.id, s] as const))("%s · %s", (_kind, id, sample) => {
    const { container } = render(<PrintDocument data={sample.data} lang={sample.data.lang} paper={sample.data.paper} id={id} />);
    const sheets = container.querySelectorAll("article.pr-sheet");
    expect(sheets.length).toBeGreaterThan(0);
    const ctx = docContext(sample.data.lang);
    // Every page is numbered "Page n of N" in the document language.
    const numbers = within(container).getAllByTestId("page-number").map((n) => n.textContent);
    expect(numbers[0]).toBe(ctx.t("doc.page", { page: 1, pages: sheets.length }));
    expect(sheets[0].getAttribute("dir")).toBe(sample.data.lang === "ar" ? "rtl" : "ltr");
    expect(sheets[0].getAttribute("lang")).toBe(sample.data.lang);
  });
});

describe("commercial invoice", () => {
  const sample = findSample("commercial-invoice", "ci-in-sa-0047")!;
  const data = sample.data as CommercialInvoiceData;

  it("prints exact totals and the amount in words in the document language", () => {
    render(<PrintDocument data={data} lang="en" paper="A4" id={sample.id} />);
    const t = commercialTotals(data);
    expect(t.total).toBe("43876.13");
    expect(screen.getAllByTestId("grand-total")[0]).toHaveTextContent("43,876.13");
    expect(screen.getAllByTestId("amount-in-words")[0]).toHaveTextContent("US Dollars Forty-Three Thousand Eight Hundred Seventy-Six and Cents Thirteen Only");
    expect(onSheets("line-amount")).toEqual(["26,968.00", "8,560.00", "5,989.38"]);
  });

  it("switches labels, number format and words with the language", () => {
    const { container } = render(<PrintDocument data={data} lang="de" paper="A4" id={sample.id} />);
    expect(container.querySelector("h1")).toHaveTextContent("Handelsrechnung");
    expect(screen.getAllByTestId("grand-total")[0]).toHaveTextContent("43.876,13");
    expect(screen.getAllByTestId("amount-in-words")[0]).toHaveTextContent("Dreiundvierzigtausendachthundertsechsundsiebzig US-Dollar und dreizehn Cent");
  });

  it("prints the pack declarations (India, IGST paid)", () => {
    render(<PrintDocument data={data} lang="en" paper="A4" id={sample.id} />);
    const decl = screen.getAllByTestId("declarations")[0];
    expect(decl.querySelector('[data-code="in.igst"]')).toBeTruthy();
    expect(decl).toHaveTextContent("on payment of integrated tax (IGST)");
  });

  it("prints the LUT declaration with its ARN when exporting without IGST", () => {
    const lut = findSample("commercial-invoice", "ci-in-de-0042")!;
    render(<PrintDocument data={lut.data} lang="en" paper="A4" id={lut.id} />);
    expect(screen.getAllByTestId("declarations")[0]).toHaveTextContent("ARN AD240326019284K");
  });
});

describe("multi-page tables", () => {
  it("splits 34 invoice lines over pages with carried totals and repeated headers", () => {
    const s = findSample("commercial-invoice", "ci-in-de-0042")!;
    const ctx = docContext("en");
    const flow = registryEntry("commercial-invoice").Component.build(s.data as CommercialInvoiceData, ctx);
    const pages = paginateFlow(flow, estimateHeights(flow), "A4");
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].carriedForward).toBe(true);
    expect(pages[1].broughtForward).toBe(true);
    expect(pages.at(-1)!.tail[1]).toBe(flow.tail.length);

    const { container } = render(<PrintDocument data={s.data} lang="en" paper="A4" id={s.id} />);
    const sheets = container.querySelectorAll("article.pr-sheet");
    expect(sheets.length).toBe(pages.length);
    // The column header repeats on the second page, which opens with "Brought forward".
    expect(sheets[1].querySelector("thead")).toHaveTextContent("Description of goods");
    expect(sheets[1].querySelector("tr.pr-carry")).toHaveTextContent("Brought forward");
    expect(sheets[0].querySelector("tr.pr-carry")).toHaveTextContent("Carried forward");
  });

  it("fits fewer lines per page on Letter than on A4", () => {
    const s = findSample("packing-list", "pl-in-de-0042")!;
    const ctx = docContext("en");
    const build = registryEntry("packing-list").Component.build;
    const flow = build(s.data as never, ctx);
    const a4 = paginateFlow(flow, estimateHeights(flow), "A4");
    const letter = paginateFlow(flow, estimateHeights(flow), "Letter");
    expect(letter.length).toBeGreaterThanOrEqual(a4.length);
    expect(letter[0].rows[1]).toBeLessThan(a4[0].rows[1]);
  });
});

describe("other layouts", () => {
  it("bill of exchange writes the amount in Portuguese words", () => {
    const s = findSample("bill-of-exchange", "boe-de-br-0088")!;
    render(<PrintDocument data={s.data} lang="pt" paper="A4" id={s.id} />);
    expect(screen.getAllByTestId("amount-in-words")[0]).toHaveTextContent("Um milhão duzentos e cinquenta mil euros");
  });

  it("VGM shows each container's verified gross mass", () => {
    const s = findSample("vgm", "vgm-in-0042")!;
    render(<PrintDocument data={s.data} lang="en" paper="A4" id={s.id} />);
    expect(onSheets("vgm")).toEqual(["25,190 kg", "24,705 kg"]);
  });

  it("insurance declaration insures invoice value + 10% exactly", () => {
    const s = findSample("insurance-declaration", "ins-in-ae-0118")!;
    render(<PrintDocument data={s.data} lang="en" paper="A4" id={s.id} />);
    expect(screen.getAllByTestId("grand-total")[0]).toHaveTextContent("46,160.84 USD");
  });

  it("labels print one label per package in the range", () => {
    const s = findSample("labels", "lbl-vn-0144")!;
    render(<PrintDocument data={s.data} lang="en" paper="A4" id={s.id} />);
    // Each label renders twice in the DOM: once off screen for measuring, once on the page.
    expect(screen.getAllByTestId("label").length).toBe(20);
  });

  it.each([
    [2, 1],
    [4, 2],
    [6, 2],
  ] as const)("labels on %i-up stock print %i per row", (perSheet, perRow) => {
    const s = findSample("labels", "lbl-vn-0144")!;
    const data = { ...(s.data as LabelsData), perSheet };
    const { container } = render(<PrintDocument data={data} lang="en" paper="A4" id={s.id} />);
    const rows = [...container.querySelectorAll("article.pr-sheet .pr-labels")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).toHaveClass(`pr-labels-${perSheet}`);
      expect(row.querySelectorAll('[data-testid="label"]').length).toBeLessThanOrEqual(perRow);
    }
    expect(rows[0].querySelectorAll('[data-testid="label"]').length).toBe(perRow);
  });

  it("certificate of analysis marks a result out of spec", () => {
    const s = findSample("certificate-of-analysis", "coa-in-ke-2611")!;
    const { container } = render(<PrintDocument data={s.data} lang="en" paper="A4" id={s.id} />);
    expect(container.querySelector("article .pr-fail")).toHaveTextContent("Out of spec");
    expect(container.querySelector("article .pr-stamp")).toHaveTextContent("Does not conform");
  });
});
