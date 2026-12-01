import { describe, expect, it } from "vitest";
import { heightOf, paginate, type FlowSpec } from "../paginate";

const base: FlowSpec = { pageHeight: 100, firstHead: 40, contHead: 10, tableHead: 5, rows: [], carry: 5, tail: [] };

function check(spec: FlowSpec) {
  const pages = paginate(spec);
  // Every row and tail block appears exactly once, in order.
  let r = 0;
  let t = 0;
  for (const p of pages) {
    expect(p.rows[0]).toBe(r);
    expect(p.tail[0]).toBe(t);
    r = p.rows[1];
    t = p.tail[1];
  }
  expect(r).toBe(spec.rows.length);
  expect(t).toBe(spec.tail.length);
  return pages;
}

describe("paginate", () => {
  it("fits a short document on one page", () => {
    const pages = check({ ...base, rows: [10, 10], tail: [20] });
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ head: "first", rows: [0, 2], tail: [0, 1], broughtForward: false, carriedForward: false, used: 85 });
  });

  it("splits long tables, repeats the header and carries totals forward", () => {
    // Page 1: 40 head + 5 header = 45; rows of 10 need 10 + 5 carry → 4 rows (85) + carry = 90.
    const pages = check({ ...base, rows: Array(12).fill(10), tail: [] });
    expect(pages.map((p) => p.rows)).toEqual([[0, 5], [5, 12]]);
    expect(pages[0].carriedForward).toBe(true);
    expect(pages[0].used).toBeLessThanOrEqual(100);
    expect(pages[1]).toMatchObject({ head: "cont", broughtForward: true, carriedForward: false });
    // Page 2: 10 cont + 5 header + 5 brought forward + 7 rows = 90.
    expect(pages[1].used).toBe(90);
  });

  it("never lets the totals start a page alone", () => {
    // Rows fill page 1 exactly; the 30-high totals don't fit → the last row moves with them.
    const pages = check({ ...base, rows: [10, 10, 10, 10, 10], tail: [30] });
    expect(pages).toHaveLength(2);
    expect(pages[0].rows).toEqual([0, 4]);
    expect(pages[0].carriedForward).toBe(true);
    expect(pages[1]).toMatchObject({ rows: [4, 5], tail: [0, 1], broughtForward: true });
  });

  it("keeps more rows with the totals when asked", () => {
    const pages = check({ ...base, rows: [10, 10, 10, 10, 10], tail: [30], keepWithTotals: 2 });
    expect(pages[0].rows).toEqual([0, 3]);
    expect(pages[1].rows).toEqual([3, 5]);
  });

  it("moves later tail blocks whole to the next page", () => {
    const pages = check({ ...base, rows: [10], tail: [20, 20, 30] });
    expect(pages.map((p) => p.tail)).toEqual([[0, 2], [2, 3]]);
    expect(pages[1].rows).toEqual([1, 1]);
    expect(pages[1].broughtForward).toBe(false);
  });

  it("never starts a page with the signature alone", () => {
    // 40 head + 5 header + 10 row = 55; totals 20 → 75; declarations 20 → 95; signature 30 doesn't fit.
    const pages = check({ ...base, rows: [10], tail: [20, 20, 30], keepWithPrevious: [false, false, true] });
    expect(pages.map((p) => p.tail)).toEqual([[0, 1], [1, 3]]);
  });

  it("paginates letters with no table", () => {
    const pages = check({ ...base, rows: [], tail: [30, 30, 30] });
    expect(pages.map((p) => p.tail)).toEqual([[0, 2], [2, 3]]);
    expect(pages[0].used).toBe(100);
  });

  it("places blocks taller than a page instead of looping", () => {
    const pages = check({ ...base, rows: [200, 10], tail: [500] });
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages.length).toBeLessThan(5);
  });

  it("handles a hundred lines across several pages within the page height", () => {
    const rows = Array.from({ length: 100 }, (_, k) => 6 + (k % 3) * 2);
    const spec = { ...base, pageHeight: 250, rows, tail: [40, 20] };
    const pages = check(spec);
    expect(pages.length).toBeGreaterThan(2);
    for (const p of pages) expect(p.used).toBeLessThanOrEqual(250);
    expect(pages.at(-1)!.tail).toEqual([0, 2]);
    expect(heightOf(rows, [0, 3])).toBe(6 + 8 + 10);
  });
});
