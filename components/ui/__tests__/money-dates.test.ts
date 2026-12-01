import { describe, expect, it } from "vitest";
import { convertQuantity, formatAmount, formatMoneyText, minorUnits, siblingUnits, unitLabel, unitWordKey } from "../lib/money";
import { addMonths, firstDayOfWeek, monthGrid, parseDateInput, parseTimeInput, utcToZoned, weekday, zonedToUtc } from "../lib/dates";
import { niceTicks } from "../chart/charts";

describe("money", () => {
  it("uses ISO 4217 minor units", () => {
    expect(minorUnits("USD")).toBe(2);
    expect(minorUnits("JPY")).toBe(0);
    expect(minorUnits("BHD")).toBe(3);
    expect(formatAmount("12450", "USD", { locale: "en" })).toBe("12,450.00");
    expect(formatAmount("1250000", "JPY", { locale: "en" })).toBe("1,250,000");
    expect(formatAmount("18.125", "BHD", { locale: "en" })).toBe("18.125");
  });
  it("shows negatives with a minus or in parentheses", () => {
    expect(formatAmount("-3200.5", "EUR", { locale: "en" })).toBe("−3,200.50");
    expect(formatAmount("-3200.5", "EUR", { locale: "en", accounting: true })).toBe("(3,200.50)");
    expect(formatAmount("12", "EUR", { locale: "en", signed: true })).toBe("+12.00");
    expect(formatMoneyText("12450", "USD", { locale: "en" })).toBe("12,450.00 USD");
  });
});

describe("quantities", () => {
  it("convert exactly between units of a kind", () => {
    expect(convertQuantity("18.4", "TNE", "KGM")).toBe("18400");
    expect(convertQuantity("18.4", "MT", "KG")).toBe("18400");
    expect(convertQuantity("1", "KGM", "LBR", 4)).toBe("2.2046");
    expect(convertQuantity("1", "KGM", "LTR")).toBeNull();
  });
  it("label units the trade way", () => {
    expect(unitLabel("TNE")).toBe("MT");
    expect(unitLabel("KGM")).toBe("kg");
    expect(unitLabel("MTQ")).toBe("CBM");
    expect(unitWordKey("XDR")).toBe("unit.XDR");
    expect(unitWordKey("KGM")).toBeNull();
    expect(siblingUnits("KGM").some((u) => u.code === "TNE")).toBe(true);
  });
});

describe("dates", () => {
  const today = "2026-12-02";
  it("parse what people type", () => {
    expect(parseDateInput("2026-12-24", "en-GB", today)).toBe("2026-12-24");
    expect(parseDateInput("24/12/2026", "en-GB", today)).toBe("2026-12-24");
    expect(parseDateInput("12/24/2026", "en-US", today)).toBe("2026-12-24");
    expect(parseDateInput("24.12.26", "de-DE", today)).toBe("2026-12-24");
    expect(parseDateInput("24 Dec", "en", today)).toBe("2026-12-24");
    expect(parseDateInput("Dec 24, 2027", "en", today)).toBe("2027-12-24");
    expect(parseDateInput("tomorrow", "en", today)).toBe("2026-12-03");
    expect(parseDateInput("+2w", "en", today)).toBe("2026-12-16");
    expect(parseDateInput("31/02/2026", "en-GB", today)).toBeNull();
    expect(parseDateInput("soon", "en", today)).toBeNull();
  });
  it("build month grids from the locale's first day", () => {
    expect(firstDayOfWeek("en-US")).toBe(7);
    expect(firstDayOfWeek("de-DE")).toBe(1);
    const grid = monthGrid("2026-12-01", 1);
    expect(grid).toHaveLength(42);
    expect(weekday(grid[0])).toBe(1);
    expect(grid).toContain("2026-12-31");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });
  it("convert wall time in a zone to UTC and back", () => {
    expect(zonedToUtc("2026-12-04", "14:00", "Asia/Kolkata")).toBe("2026-12-04T08:30:00.000Z");
    expect(zonedToUtc("2026-07-01", "09:00", "Europe/Berlin")).toBe("2026-07-01T07:00:00.000Z");
    expect(utcToZoned("2026-12-04T08:30:00.000Z", "Asia/Kolkata")).toEqual({ date: "2026-12-04", time: "14:00" });
    expect(utcToZoned("2026-12-04T23:30:00.000Z", "Asia/Tokyo")).toEqual({ date: "2026-12-05", time: "08:30" });
  });
  it("parse times", () => {
    expect(parseTimeInput("9")).toBe("09:00");
    expect(parseTimeInput("930")).toBe("09:30");
    expect(parseTimeInput("9.30 pm")).toBe("21:30");
    expect(parseTimeInput("12am")).toBe("00:00");
    expect(parseTimeInput("25:00")).toBeNull();
  });
});

describe("chart ticks", () => {
  it("are clean numbers covering the range", () => {
    expect(niceTicks(0, 251000)).toEqual([0, 100000, 200000, 300000]);
    expect(niceTicks(0, 52)).toEqual([0, 20, 40, 60]);
    expect(niceTicks(-10, 30)[0]).toBeLessThanOrEqual(-10);
  });
});
