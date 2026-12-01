import { describe, expect, it } from "vitest";
import { addDays, addMonths, compareDates, daysBetween, isIsoDate, laterOf, todayIn } from "../dates";

describe("date-only arithmetic", () => {
  it("adds days and months, clamping month ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-05-17", 15)).toBe("2027-08-17");
  });

  it("counts days and compares", () => {
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(daysBetween("2026-12-31", "2026-12-01")).toBe(-30);
    expect(compareDates("2026-01-02", "2026-01-10")).toBe(-1);
    expect(laterOf("2026-01-02", null)).toBe("2026-01-02");
    expect(laterOf("2026-01-02", "2026-03-01")).toBe("2026-03-01");
  });

  it("validates and reads today in a zone", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("02/12/2026")).toBe(false);
    const t = Date.UTC(2026, 11, 1, 20, 0, 0); // 1 Dec 20:00 UTC = 2 Dec 01:30 in Kolkata
    expect(todayIn("UTC", t)).toBe("2026-12-01");
    expect(todayIn("Asia/Kolkata", t)).toBe("2026-12-02");
  });
});
