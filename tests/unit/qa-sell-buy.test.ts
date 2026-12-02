import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatAmount, formatCompact, moneyLocale, unitLabel } from "@/components/ui/lib/money";
import { touchTarget } from "@/components/ui/styles";

/** QA sweep (Sell, Buy, Masters): the shared display rules those screens rely on. */
describe("money grouping follows the currency, not only the language", () => {
  it("groups rupees in lakhs and crores under South Asian locales", () => {
    expect(moneyLocale("en-IN", "INR")).toBe("en-IN");
    expect(formatAmount("1480000", "INR", { locale: "en-IN" })).toBe("14,80,000.00");
  });

  it("groups every other currency internationally, even for an Indian workspace", () => {
    expect(moneyLocale("en-IN", "USD")).toBe("en-US");
    expect(moneyLocale("hi-IN", "EUR")).toBe("hi");
    expect(formatAmount("176250", "USD", { locale: "en-IN" })).toBe("176,250.00");
    expect(formatAmount("750000", "EUR", { locale: "en-IN" })).toBe("750,000.00");
    expect(formatCompact("276000", moneyLocale("en-IN", "USD"))).toBe("276K");
  });

  it("leaves other locales alone", () => {
    expect(moneyLocale("de-DE", "USD")).toBe("de-DE");
    expect(moneyLocale("en", "INR")).toBe("en");
  });
});

describe("units read as people write them", () => {
  it("turns UN/ECE codes into labels", () => {
    expect(unitLabel("KGM")).toBe("kg");
    expect(unitLabel("TNE")).toBe("MT");
    expect(unitLabel("C62")).toBe("pcs");
    expect(unitLabel("MTR")).toBe("m");
  });
});

describe("touch targets", () => {
  it("adds a 44 px hit area on phones and on any coarse pointer", () => {
    // The recipe is the shared `hit` utility; its CSS covers phone widths and coarse pointers.
    expect(touchTarget).toBe("hit");
    const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
    const hit = css.slice(css.indexOf("@utility hit {"), css.indexOf("@utility hit {") + 600);
    expect(hit).toMatch(/pointer: coarse/);
    expect(hit).toMatch(/max-width: 47\.99rem|width < 48rem/);
    expect(hit).toMatch(/44px|2\.75rem/);
  });
});
