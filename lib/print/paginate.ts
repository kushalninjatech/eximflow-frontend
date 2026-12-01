/**
 * Pagination for printed documents. A document is a flow: head blocks (letterhead, parties, references) on the
 * first page, a line table whose header repeats on every page it continues to, then tail blocks (totals, amount in
 * words, declarations, bank details, signatures) that never split. Heights come from measuring the rendered blocks
 * (browser) or from estimates (server, tests); the arithmetic here is pure so it can be tested to the millimetre.
 *
 * Rules:
 * - Rows fill a page; when the table continues, the page ends with a "Carried forward" row and the next page starts
 *   with the column header and a "Brought forward" row.
 * - Tail blocks are unbreakable and keep their order.
 * - The first tail block (the totals) never starts a page on its own: the last `keepWithTotals` rows move with it.
 * - A tail block marked `keepWithPrevious` (the signature) takes the block before it along to a new page.
 * - A block taller than a whole page is placed anyway (it overflows rather than looping forever).
 */

export interface FlowSpec {
  /** Usable content height of one page, in any unit (px or mm), after margins and the page footer. */
  pageHeight: number;
  /** Head blocks on page 1 (letterhead, title, parties, references). */
  firstHead: number;
  /** The compact continuation header on pages 2+. */
  contHead: number;
  /** The table's column header row; repeated on every page that has rows. */
  tableHead: number;
  /** Each line's height, in order. */
  rows: readonly number[];
  /** Height of a "Carried forward" / "Brought forward" row. */
  carry: number;
  /** Unbreakable blocks after the table, in order. */
  tail: readonly number[];
  /** Rows kept together with the first tail block when it moves to a new page (default 1). */
  keepWithTotals?: number;
  /** Per tail block: never start a page with it alone — the block before it moves along (signatures). */
  keepWithPrevious?: readonly boolean[];
}

export interface PageSlice {
  index: number;
  head: "first" | "cont";
  /** Rows on this page: [start, end). Empty when start === end. */
  rows: [number, number];
  /** Tail blocks on this page: [start, end). */
  tail: [number, number];
  /** The table started on an earlier page and continues here (print "Brought forward" + repeat the header). */
  broughtForward: boolean;
  /** The table continues on the next page (print "Carried forward"). */
  carriedForward: boolean;
  /** Height used, for tests and debugging. */
  used: number;
}

export function paginate(spec: FlowSpec): PageSlice[] {
  const { pageHeight, rows, tail, carry, tableHead } = spec;
  const keep = Math.max(0, spec.keepWithTotals ?? 1);
  const pages: PageSlice[] = [];
  let i = 0;
  let t = 0;
  // Guard: every iteration places at least one row or one tail block.
  for (let index = 0; index < 10_000; index++) {
    const head = index === 0 ? "first" : "cont";
    const headH = index === 0 ? spec.firstHead : spec.contHead;
    const start = i;
    const tStart = t;
    const broughtForward = index > 0 && i > 0 && i < rows.length;
    const hasRows = i < rows.length;
    let used = headH + (hasRows ? tableHead : 0) + (broughtForward ? carry : 0);

    // Rows: reserve the carry row unless this is the last row.
    while (i < rows.length) {
      const last = i === rows.length - 1;
      const need = rows[i] + (last ? 0 : carry);
      if (used + need <= pageHeight || i === start) {
        used += rows[i];
        i++;
      } else break;
    }

    let carryCounted = false;
    // Tail blocks once every row is placed.
    if (i === rows.length) {
      while (t < tail.length && used + tail[t] <= pageHeight) {
        used += tail[t];
        t++;
      }
      // A signature never opens a page alone: move the block before it too (if this page keeps other content).
      if (t < tail.length && t > tStart && spec.keepWithPrevious?.[t] && (t - 1 > tStart || i > start)) {
        t--;
        used -= tail[t];
      }
      // Totals must not start a page alone: pull the last rows over with them.
      const rowsHere = i - start;
      if (t === 0 && tail.length > 0 && rows.length > 0 && keep > 0 && rowsHere > keep) {
        for (let k = 0; k < keep; k++) {
          i--;
          used -= rows[i];
        }
        // The table now continues: make room for the carry row.
        while (used + carry > pageHeight && i - start > 1) {
          i--;
          used -= rows[i];
        }
        used += carry;
        carryCounted = true;
      } else if (t === tStart && i === start && t < tail.length) {
        // Nothing fits on an empty page: place the oversized block anyway.
        used += tail[t];
        t++;
      }
    }

    const carriedForward = i < rows.length;
    if (carriedForward && !carryCounted) used += carry; // reserved during the row loop
    pages.push({ index, head, rows: [start, i], tail: [tStart, t], broughtForward, carriedForward, used });
    if (i >= rows.length && t >= tail.length) break;
  }
  return pages;
}

/** Sum of the heights of rows [start, end). */
export function heightOf(values: readonly number[], [start, end]: [number, number]): number {
  let h = 0;
  for (let k = start; k < end; k++) h += values[k];
  return h;
}
