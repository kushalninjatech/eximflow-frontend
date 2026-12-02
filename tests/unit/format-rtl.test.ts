import { afterEach, describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDuration, formatInZones, formatMoney, formatQuantity, formatRelative, formatTime } from "@/lib/format";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";

// Right-to-left UI with a left-to-right format locale: values are first-strong isolated so the bidi algorithm
// can't reorder "19 Nov, 22:51 IST" into "Nov, 22:51 IST 19" inside Arabic text.
const FSI = "⁨";
const PDI = "⁩";
const at = "2026-11-19T17:21:00Z";

afterEach(() => resetLocaleContext());

describe("formatting in a right-to-left UI", () => {
  it("isolates dates, times, money, quantities and durations", () => {
    setLocaleContext({ uiLocale: "ar", formatLocale: "en-IN", timeZone: "Asia/Kolkata" });
    for (const s of [
      formatDate(at),
      formatTime(at),
      formatDateTime(at, { zone: true }),
      formatMoney({ amount: "74148", currency: "EUR" }),
      formatQuantity({ value: "15600", unit: "kg" }),
      formatRelative(at, Date.parse(at) - 26 * 3_600_000),
      formatDuration(3 * 3_600_000),
    ]) {
      expect(s.startsWith(FSI) && s.endsWith(PDI), s).toBe(true);
    }
    expect(formatDate(at)).toBe(`${FSI}19 Nov${PDI}`);
  });

  it("keeps the zone comparison working on isolated strings", () => {
    setLocaleContext({ uiLocale: "ar-XB", formatLocale: "en-IN", timeZone: "Asia/Kolkata" });
    expect(formatInZones(at, "Asia/Kolkata").same).toBe(true);
    expect(formatInZones(at, "Europe/Berlin").same).toBe(false);
  });

  it("leaves left-to-right UIs and right-to-left format locales untouched", () => {
    setLocaleContext({ uiLocale: "en", formatLocale: "en-IN", timeZone: "Asia/Kolkata" });
    expect(formatDate(at)).toBe("19 Nov");
    setLocaleContext({ uiLocale: "ar", formatLocale: "ar-AE", timeZone: "Asia/Dubai" });
    expect(formatDate(at)).not.toContain(FSI);
  });
});
