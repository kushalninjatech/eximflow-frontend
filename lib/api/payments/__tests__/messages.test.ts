import { describe, expect, it } from "vitest";
import { makeTranslator } from "@/lib/i18n/translator";
import money from "@/messages/en/money.json";
import { MONEY_COPY, type MoneyCopyKey } from "../copy";
import { moneyCopy } from "../adapter";

describe("money catalogue", () => {
  it("carries every rule the mock and the server can raise, word for word", () => {
    expect(Object.keys(money.rules).sort()).toEqual(Object.keys(MONEY_COPY).sort());
    for (const [k, v] of Object.entries(MONEY_COPY)) expect(money.rules[k as MoneyCopyKey]).toBe(v);
  });

  it("formats rule messages with their parameters through the translator", () => {
    const t = makeTranslator("money");
    const params = { invoice: "INV-2026-0144", from: "EUR", to: "GBP", date: "2026-12-02" };
    expect(t("rules.allocation_needs_rate", params)).toBe(moneyCopy("allocation_needs_rate", params));
    expect(t("rules.credit_exceeds_outstanding", { outstanding: "USD 400.00" })).toBe("A credit note can't be more than is still owed (USD 400.00). A larger credit is a refund.");
    expect(t("overview.incentivesBlocked", { count: 3 })).toBe("3 claims blocked");
  });

  it("proceeds catalogue loads", () => {
    const t = makeTranslator("proceeds");
    expect(t("realisation.recordStep", { stage: "e-BRC filed" })).toBe("Record e-BRC filed");
    expect(t("incentive.status.eligible")).toBe("Ready to claim");
  });
});
