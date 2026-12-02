import { afterEach, describe, expect, it } from "vitest";
import {
  countdownTone,
  currencyMinorUnits,
  formatBaseEquivalent,
  formatClock,
  formatConfidence,
  formatCountdown,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatDuration,
  formatInZones,
  formatMoney,
  formatMoneyCompact,
  formatMoneyParts,
  formatNumber,
  formatPercent,
  formatQuantity,
  formatRelative,
  formatTime,
  greeting,
  parseDecimal,
} from "@/lib/format";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";
import { loadMessages, setActiveMessages, enMessages } from "@/lib/i18n/messages";

const NBSP = " ";
afterEach(() => {
  resetLocaleContext();
  setActiveMessages(enMessages);
});

describe("money", () => {
  it("formats exact money from decimal strings", () => {
    expect(formatMoney({ amount: "64200.0000", currency: "USD" })).toBe("$64,200.00");
    expect(formatMoney({ amount: "-12.5", currency: "EUR" })).toBe("−€12.50");
    expect(formatMoney({ amount: "1250000", currency: "INR" }, { decimals: 0 })).toBe("₹12,50,000");
  });

  it("uses ISO 4217 minor units", () => {
    expect(currencyMinorUnits("JPY")).toBe(0);
    expect(currencyMinorUnits("USD")).toBe(2);
    expect(currencyMinorUnits("KWD")).toBe(3);
    expect(formatMoney({ amount: "1500", currency: "JPY" })).toBe("¥1,500");
    expect(formatMoney({ amount: "12.5", currency: "KWD" }, { display: "code" })).toBe("12.500 KWD");
  });

  it("never rounds silently and never goes through a float", () => {
    expect(formatMoney({ amount: "10.005", currency: "USD" })).toBe("$10.005");
    expect(formatMoney({ amount: "10.0050", currency: "USD" })).toBe("$10.005");
    // beyond float precision
    expect(formatMoney({ amount: "90071992547409.93", currency: "USD" }, { locale: "en-US" })).toBe("$90,071,992,547,409.93");
    expect(formatDecimal("12345678901234567.891")).toBe("12,34,56,78,90,12,34,567.891");
  });

  it("follows the format locale for grouping and symbol position", () => {
    setLocaleContext({ formatLocale: "de-DE" });
    expect(formatMoney({ amount: "1234.5", currency: "EUR" })).toBe(`1.234,50${NBSP}€`);
    setLocaleContext({ formatLocale: "en-US" });
    expect(formatMoney({ amount: "1250000", currency: "INR" }, { decimals: 0 })).toBe("₹1,250,000");
  });

  it("writes currency codes for finance tables and parentheses for negatives", () => {
    expect(formatMoney({ amount: "12450", currency: "USD" }, { display: "code" })).toBe("12,450.00 USD");
    expect(formatMoney({ amount: "-12.5", currency: "USD" }, { negative: "parens" })).toBe("($12.50)");
    expect(formatMoney({ amount: "-12.5", currency: "USD" }, { negative: "parens", display: "code" })).toBe("(12.50 USD)");
    expect(formatMoney({ amount: "-0.00", currency: "USD" })).toBe("$0.00");
    expect(formatMoney({ amount: "250", currency: "AED" })).toBe(`AED${NBSP}250.00`);
  });

  it("splits money into parts", () => {
    expect(formatMoneyParts({ amount: "-12450", currency: "USD" })).toEqual({ negative: true, amount: "12,450.00", symbol: "$", currency: "USD", symbolFirst: true });
  });

  it("formats compact money", () => {
    expect(formatMoneyCompact({ amount: "1840000", currency: "USD" })).toBe("$1.84M");
    expect(formatMoneyCompact({ amount: "212000", currency: "USD" })).toBe("$212K");
    expect(formatMoneyCompact({ amount: "420000", currency: "INR" })).toBe("₹4.2L");
    expect(formatMoneyCompact({ amount: "-5000", currency: "EUR" })).toBe("−€5K");
  });

  it("shows the base-currency equivalent with rate and date", () => {
    expect(formatBaseEquivalent({ amount: "1037420", currency: "INR" }, "83.33", "2026-11-28T06:00:00Z", { decimals: 0 })).toBe("₹10,37,420 at 83.33 on 28 Nov");
  });

  it("rejects non-decimal amounts", () => {
    expect(() => parseDecimal("1,200.00")).toThrow();
    expect(() => formatMoney({ amount: "abc", currency: "USD" })).toThrow();
  });
});

describe("numbers and quantities", () => {
  it("keeps the precision of quantities and always shows the unit", () => {
    expect(formatQuantity({ value: "18.400", unit: "MT" })).toBe(`18.400${NBSP}MT`);
    expect(formatQuantity({ value: "80", unit: "drums" })).toBe(`80${NBSP}drums`);
    expect(formatQuantity({ value: "18.4", unit: "MT" }, { decimals: 3 })).toBe(`18.400${NBSP}MT`);
  });
  it("formats numbers and percentages", () => {
    expect(formatNumber(1200)).toBe("1,200");
    expect(formatNumber("3.5", 2)).toBe("3.50");
    expect(formatNumber(-4)).toBe("−4");
    expect(formatPercent(0.125, 1)).toBe("12.5%");
  });
});

describe("dates, times and zones", () => {
  const at = "2026-12-01T12:30:00Z";
  it("renders in the user's zone by default and in any zone on request", () => {
    expect(formatTime(at)).toBe("18:00");
    expect(formatTime(at, "Europe/Berlin")).toBe("13:30");
    expect(formatTime(at, "America/New_York", { hour12: true })).toMatch(/07:30\s?am/i);
    expect(formatDate(at)).toBe("1 Dec");
    expect(formatDateTime(at, { year: true })).toBe("1 Dec 2026, 18:00");
  });
  it("shows a deadline in the place's zone and the viewer's", () => {
    const z = formatInZones(at, "Asia/Kolkata", "Europe/Berlin");
    expect(z.place).toContain("18:00");
    expect(z.viewer).toContain("13:30");
    expect(z.same).toBe(false);
    expect(formatInZones(at, "Asia/Kolkata", "Asia/Kolkata").same).toBe(true);
  });
  it("formats relative time", () => {
    const now = Date.parse(at);
    expect(formatRelative(now + 6 * 3600_000, now)).toMatch(/^in 6\s?hr?$/);
    expect(formatRelative(now - 3 * 86_400_000, now)).toMatch(/^3\s?d(ays?)? ago$/);
    expect(formatRelative(now + 20_000, now)).toBe("now");
  });
  it("greets by the user's local hour", () => {
    expect(greeting(new Date("2026-12-01T03:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-01T09:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-01T14:00:00Z"))).toBe("Good evening");
  });
});

describe("durations and countdowns", () => {
  const m = 60_000;
  it("formats durations and overdue", () => {
    expect(formatDuration(14 * 60 * m + 10 * m)).toBe("14h 10m");
    expect(formatDuration(28 * 60 * m)).toBe("1d 4h");
    expect(formatDuration(-3 * 24 * 60 * m)).toBe("overdue 3d");
    expect(formatDuration(45 * m)).toBe("45m");
    expect(formatClock((14 * 3600 + 10 * 60 + 22) * 1000)).toBe("14:10:22");
  });
  it("changes countdown tone at 48 h and 6 h", () => {
    const now = 0;
    const h = 3600_000;
    expect(countdownTone(new Date(now + 49 * h), now)).toBe("neutral");
    expect(countdownTone(new Date(now + 48 * h), now)).toBe("warn");
    expect(countdownTone(new Date(now + 7 * h), now)).toBe("warn");
    expect(countdownTone(new Date(now + 6 * h), now)).toBe("block");
    expect(countdownTone(new Date(now - h), now)).toBe("block");
    expect(formatCountdown(new Date(now - 2 * h), now)).toEqual({ text: "overdue 2h 0m", tone: "block", missed: true });
  });
});

describe("wording follows the UI catalogue", () => {
  it("states confidence as a plain percentage", () => {
    expect(formatConfidence(0.973)).toBe("97% confident");
  });
  it("uses the active catalogue (pseudo-locale)", async () => {
    setActiveMessages(await loadMessages("en-XA"));
    setLocaleContext({ uiLocale: "en-XA" });
    expect(formatConfidence(0.5)).toMatch(/^\[50% çóñƒíðéñţ ~+\]$/);
  });
});

describe("week start and fiscal year (plan §7)", () => {
  it("takes the first day of the week from the workspace locale", async () => {
    const { localeFirstDayOfWeek, getFirstDayOfWeek, weekdayNames } = await import("@/lib/format");
    expect(localeFirstDayOfWeek("de-DE")).toBe(1);
    expect(localeFirstDayOfWeek("en-US")).toBe(7);
    expect(localeFirstDayOfWeek("ar-EG")).toBe(6);
    expect(localeFirstDayOfWeek("en-GB")).toBe(1);
    setLocaleContext({ formatLocale: "de-DE" });
    expect(getFirstDayOfWeek()).toBe(1);
    expect(weekdayNames("short")[0]).toBe("Mon");
    setLocaleContext({ formatLocale: "en-US" });
    expect(weekdayNames("short")[0]).toBe("Sun");
  });

  it("lets the person's own week start win over the workspace's", async () => {
    const { getFirstDayOfWeek, weekdayOrder } = await import("@/lib/format");
    setLocaleContext({ formatLocale: "en-US", firstDayOfWeek: 1 });
    expect(getFirstDayOfWeek()).toBe(1);
    expect(weekdayOrder(6)).toEqual([6, 7, 1, 2, 3, 4, 5]);
  });

  it("starts weeks and month grids on the viewer's first day", async () => {
    const { weekStart, monthGrid } = await import("@/lib/dates");
    setLocaleContext({ firstDayOfWeek: 1 });
    expect(weekStart("2026-12-02")).toBe("2026-11-30"); // Monday
    expect(monthGrid("2026-12-15")[0]).toBe("2026-11-30");
    setLocaleContext({ firstDayOfWeek: 7 });
    expect(weekStart("2026-12-02")).toBe("2026-11-29"); // Sunday
    setLocaleContext({ firstDayOfWeek: 6 });
    expect(weekStart("2026-12-02")).toBe("2026-11-28"); // Saturday
  });

  it("names the fiscal year from the workspace's start month", async () => {
    const { fiscalYearOf } = await import("@/lib/format");
    setLocaleContext({ fiscalYearStartMonth: 4 }); // India
    expect(fiscalYearOf("2026-12-02")).toMatchObject({ startYear: 2026, from: "2026-04-01", to: "2027-03-31", label: "FY 2026–27" });
    expect(fiscalYearOf("2027-02-10").label).toBe("FY 2026–27");
    setLocaleContext({ fiscalYearStartMonth: 7 }); // Kenya
    expect(fiscalYearOf("2026-06-30")).toMatchObject({ from: "2025-07-01", to: "2026-06-30", label: "FY 2025–26" });
    setLocaleContext({ fiscalYearStartMonth: 1 });
    expect(fiscalYearOf("2026-12-02")).toMatchObject({ from: "2026-01-01", to: "2026-12-31", label: "FY 2026" });
  });

  it("uses the workspace's zone for calendar days", async () => {
    const { dayKey } = await import("@/lib/dates");
    setLocaleContext({ workspaceTimeZone: "America/New_York" });
    expect(dayKey("2026-12-02T03:00:00Z")).toBe("2026-12-01");
    setLocaleContext({ workspaceTimeZone: "Asia/Kolkata" });
    expect(dayKey("2026-12-01T20:00:00Z")).toBe("2026-12-02");
  });
});
