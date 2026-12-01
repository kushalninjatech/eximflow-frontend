import { beforeEach, describe, expect, it } from "vitest";
import { IN_PACK } from "@/lib/api/payments/legacy/fixtures";
import * as m from "@/lib/api/payments/legacy/mock";
import { addDays, dayKey } from "@/lib/dates";
import { invoiceCalendarEvents, invoiceTimelineRows, matchesInvoice, searchGroups } from "../invoice-views";

beforeEach(() => m.resetPaymentsMock());

const page = () => m.getInvoices({ bucket: "all", group_by: "ageing", include_empty: false });
const all = () => page().groups.flatMap((g) => g.items);
const ids = (q: string) => all().filter((r) => matchesInvoice(r, q)).map((r) => r.id).sort();

describe("invoice search", () => {
  it("matches invoice number, buyer and shipment ref; every word must match", () => {
    expect(ids("")).toHaveLength(22);
    expect(ids("0371")).toEqual(["inv-0371"]);
    expect(ids("INV 0391")).toEqual(["inv-0388", "inv-0391"]); // 0391 is also a shipment ref
    expect(ids("INV 0391 red sea")).toEqual(["inv-0391"]);
    expect(ids("inv/26-27/0355")).toEqual(["inv-0355"]);
    expect(ids("exp-0391")).toEqual(["inv-0388", "inv-0391"]);
    expect(ids("red sea")).toEqual(["inv-0391", "inv-0399"]);
    expect(ids("rhein exp-0418")).toEqual(["inv-0384"]);
    expect(ids("no such buyer")).toEqual([]);
  });

  it("recounts and re-sums groups exactly, and drops empty ones unless asked", () => {
    const groups = searchGroups(page().groups, "casa nova", false);
    expect(groups.map((g) => [g.key, g.count, g.sum?.amount])).toEqual([
      ["not_due", 2, "139900.0000"],
      ["overdue_31_60", 1, "68300.0000"],
    ]);
    expect(searchGroups(page().groups, "casa nova", true)).toHaveLength(page().groups.length);
    const groups0 = page().groups;
    expect(searchGroups(groups0, "  ", false)).toBe(groups0);
  });
});

describe("timeline and calendar", () => {
  const now = Date.now();
  const onOpen = () => {};

  it("draws invoice date → due, then overdue or promised, with reminder and realisation marks", () => {
    const rows = invoiceTimelineRows(all(), { now, reminders: m.getReminders(), pack: IN_PACK, onOpen });
    const late = rows.find((r) => r.id === "inv-0371")!;
    expect(late.bars.map((b) => b.tone)).toEqual(["neutral", "warn"]);
    expect(late.marks!.map((x) => x.label)).toEqual(["Reminder drafted · waiting in Approvals", "Realise by · needed for the e-BRC"]);
    const promised = rows.find((r) => r.id === "inv-0391")!;
    expect(promised.bars.map((b) => [b.tone, b.label])).toEqual([["neutral", "CAD"], ["ok", "Promised"]]);
    expect(promised.caption).toMatch(/promised/);
    const reminded = rows.find((r) => r.id === "inv-0355")!;
    expect(reminded.marks!.some((x) => x.label === "Reminder sent")).toBe(true);
  });

  it("puts due, promised and realise-by dates on the calendar, plus certificate filing deadlines that match the search", () => {
    const realisation = m.getRealisation().items;
    const events = invoiceCalendarEvents(all(), { now, realisation, pack: IN_PACK, query: "", onOpen, onOpenRealisation: onOpen });
    expect(events.find((e) => e.id === "inv-0391:promised")).toMatchObject({ at: addDays(dayKey(now), 2), tone: "ok" });
    expect(events.find((e) => e.id === "inv-0355:due")).toMatchObject({ tone: "block" });
    expect(events.filter((e) => e.id.endsWith(":file")).map((e) => [e.id, e.tone])).toEqual([
      ["rl-0365:file", "block"],
      ["rl-0360:file", "block"],
      ["rl-0357:file", "warn"],
      ["rl-0352:file", "warn"],
    ]);
    const searched = invoiceCalendarEvents(all().filter((r) => matchesInvoice(r, "veldhuis")), { now, realisation, pack: IN_PACK, query: "veldhuis", onOpen, onOpenRealisation: onOpen });
    expect(searched.filter((e) => e.id.endsWith(":file")).map((e) => e.id)).toEqual(["rl-0365:file"]);
    expect(searched.every((e) => e.title.startsWith("Veldhuis"))).toBe(true);
  });
});
