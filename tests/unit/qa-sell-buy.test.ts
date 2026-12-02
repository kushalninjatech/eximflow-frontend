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
    expect(touchTarget).toContain("max-md:after:h-11");
    expect(touchTarget).toContain("pointer-coarse:after:h-11");
    expect(touchTarget).toContain("max-md:after:content-['']");
  });
});
