import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { makeTranslator } from "@/lib/i18n";
import type { LetterOfCredit } from "@/lib/api/lc";
import { clauseText } from "@/components/lc/scrutiny-tab";
import { changeValue } from "@/components/lc/amendments-tab";
import { UsageBar, currencyChoices, TRADE_CURRENCIES } from "@/components/customs/shared";

const t = makeTranslator("lc");
const lc = {
  currency: "USD",
  amount: "82500.00",
  expiry_date: "2026-12-25",
  expiry_place: "KOREA",
  latest_shipment_date: "2026-12-10",
  partial_shipments: "allowed",
  partial_shipments_text: "ALLOWED",
  transhipment: "not_allowed",
  transhipment_text: "NOT ALLOWED",
} as unknown as LetterOfCredit;

describe("clauseText (LC-03c scrutiny, LC-04 request)", () => {
  it("names shipment terms instead of showing the enum, dropping wording that only repeats it", () => {
    expect(clauseText({ clause_key: "43T", text: "not_allowed — NOT ALLOWED" }, lc, t)).toBe("Not allowed");
    expect(clauseText({ clause_key: "43P", text: "allowed — ALLOWED" }, lc, t)).toBe("Allowed");
  });

  it("keeps wording that adds something to the term", () => {
    const withWording = { ...lc, transhipment: "conditional", transhipment_text: "ONLY AT COLOMBO" } as LetterOfCredit;
    expect(clauseText({ clause_key: "43T", text: "x" }, withWording, t)).toBe("Conditional — ONLY AT COLOMBO");
  });

  it("formats the amount with its currency, and dates as dates", () => {
    expect(clauseText({ clause_key: "32B", text: "USD 82500.00" }, lc, t)).toMatch(/82,500\.00 USD/);
    expect(clauseText({ clause_key: "31D", text: "2026-12-25 KOREA" }, lc, t)).toBe("25 Dec 2026 · KOREA");
    expect(clauseText({ clause_key: "44C", text: "2026-12-10" }, lc, t)).toBe("10 Dec 2026");
  });

  it("leaves documents, conditions and free wording verbatim", () => {
    expect(clauseText({ clause_key: "46A.1", text: "SIGNED COMMERCIAL INVOICE IN 3 ORIGINALS" }, lc, t)).toBe("SIGNED COMMERCIAL INVOICE IN 3 ORIGINALS");
    expect(clauseText({ clause_key: "48", text: "15 DAYS AFTER SHIPMENT DATE" }, lc, t)).toBe("15 DAYS AFTER SHIPMENT DATE");
  });

  it("falls back to the server's text when the LC lacks the structured value", () => {
    const noDate = { ...lc, latest_shipment_date: null, transhipment: null, transhipment_text: null } as unknown as LetterOfCredit;
    expect(clauseText({ clause_key: "44C", text: "SEE 44D" }, noDate, t)).toBe("SEE 44D");
    expect(clauseText({ clause_key: "43T", text: "raw" }, noDate, t)).toBe("raw");
  });
});

describe("changeValue (LC-03d / LC-05 MT707 changes)", () => {
  it("shows ISO days as dates and everything else as sent", () => {
    expect(changeValue("2027-01-11")).toBe("11 Jan 2027");
    expect(changeValue("TRANSHIPMENT ALLOWED")).toBe("TRANSHIPMENT ALLOWED");
    expect(changeValue("120000.00")).toBe("120000.00");
    expect(changeValue(21)).toBe("21");
  });

  it("marks a missing side with a dash", () => {
    expect(changeValue(null)).toBe("—");
    expect(changeValue(undefined)).toBe("—");
    expect(changeValue("")).toBe("—");
  });
});

describe("currencyChoices (no country assumed)", () => {
  it("puts the workspace's base currency first, then currencies in use, without duplicates", () => {
    const list = currencyChoices("KES", ["EUR", null, "KES", "XOF"]);
    expect(list.slice(0, 3)).toEqual(["KES", "EUR", "XOF"]);
    expect(new Set(list).size).toBe(list.length);
    for (const c of TRADE_CURRENCIES) expect(list).toContain(c);
  });

  it("does not default to INR", () => {
    expect(currencyChoices("USD")[0]).toBe("USD");
  });
});

describe("UsageBar tones", () => {
  it("a credit line at its limit is a block; an LC fully drawn is complete", () => {
    const { rerender } = render(<UsageBar pct={100} label="Facility used" />);
    const meter = screen.getByRole("meter", { name: "Facility used" });
    expect(meter.firstElementChild?.className).toContain("bg-block");
    rerender(<UsageBar pct={100} label="Facility used" kind="progress" />);
    expect(screen.getByRole("meter").firstElementChild?.className).toContain("bg-ok");
  });

  it("warns from 85% on a limit and clamps the width", () => {
    render(<UsageBar pct={140} label="Over" />);
    const meter = screen.getByRole("meter", { name: "Over" });
    expect(meter.getAttribute("aria-valuenow")).toBe("100");
    expect((meter.firstElementChild as HTMLElement).style.width).toBe("100%");
    render(<UsageBar pct={90} label="Near" />);
    expect(screen.getByRole("meter", { name: "Near" }).firstElementChild?.className).toContain("bg-warn");
  });
});
