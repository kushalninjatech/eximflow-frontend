import { beforeEach, describe, expect, it } from "vitest";
import { listDocumentsMock, resetDocumentsMock } from "@/lib/api/documents/legacy/mock-state";
import { byShipment, byStatus, calendarEvents, timelineRows } from "../views";

beforeEach(() => resetDocumentsMock());

describe("documents views", () => {
  it("board groups by review status, and by shipment", () => {
    const docs = listDocumentsMock();
    expect(byStatus(docs).map((c) => [c.key, c.items.length])).toEqual([
      ["reading", 1],
      ["needs_review", 2],
      ["correction_requested", 0],
      ["checked", 2],
    ]);
    expect(byShipment(docs).map((c) => [c.key, c.items.length])).toEqual([
      ["EXP-0402", 1],
      ["EXP-0409", 1],
      ["EXP-0415", 2],
      ["EXP-0418", 1],
    ]);
  });

  it("timeline: received → read → review per document, with the cut-off it matters for", () => {
    const now = Date.now();
    const rows = timelineRows(listDocumentsMock(), now);
    const bl = rows.find((r) => r.id === "doc-bl-0409")!;
    expect(bl.bars.map((b) => [b.tone, b.label])).toEqual([["soft", "Reading"], ["block", "Waiting on review"]]);
    expect(bl.marks).toEqual([expect.objectContaining({ tone: "block", label: "SI cut-off · EXP-0409" })]);
    const pl = rows.find((r) => r.id === "doc-pl-0415")!;
    expect(pl.bars[1]).toMatchObject({ tone: "ok", label: "Checked" });
    expect(pl.caption).toMatch(/→ checked \d+ \w+$/);
    expect(pl.ariaLabel).toMatch(/Received .*, read .*, checked /);
    expect(rows.find((r) => r.id === "doc-coa-0415")!.bars).toHaveLength(1);
  });

  it("calendar: one received event per document and one event per shipment cut-off", () => {
    const events = calendarEvents(listDocumentsMock(), Date.now());
    expect(events.filter((e) => e.id.startsWith("received-"))).toHaveLength(5);
    const cutoffs = events.filter((e) => e.id.startsWith("cutoff-"));
    // PL and CoA for EXP-0415 share the SI cut-off
    expect(cutoffs.map((e) => e.title).sort()).toEqual(["DG declaration · EXP-0418", "Gate-in · EXP-0402", "SI cut-off · EXP-0409", "SI cut-off · EXP-0415"]);
    expect(cutoffs.find((e) => e.title === "Gate-in · EXP-0402")!.tone).toBe("ok");
    expect(cutoffs.find((e) => e.title === "SI cut-off · EXP-0409")!.tone).toBe("block");
  });
});
