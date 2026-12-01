import { beforeEach, describe, expect, it } from "vitest";
import { add, multiply } from "../decimal";
import { ordersFixture, winRateFixture } from "../fixtures";
import { computeKpis, filterOrders, groupOrders } from "../grouping";
import { ordersApi, resetOrdersMock } from "../index";

const rows = () => ordersFixture();

describe("orders grouping", () => {
  it("groups by stage in pipeline order with exact sums", () => {
    const groups = groupOrders(rows(), "stage");
    expect(groups.map((g) => [g.label, g.count])).toEqual([
      ["Requirements", 3],
      ["Quotation sent", 3],
      ["PO received", 2],
      ["PI issued", 1],
    ]);
    expect(groups[0].sums).toEqual([{ amount: "197118.00", currency: "USD" }]);
    expect(groups[0].sum_estimated).toBe(true);
    expect(groups[1].sums).toEqual([{ amount: "235750.00", currency: "USD" }]);
    expect(groups[1].sum_estimated).toBe(false);
    expect(groups[2].sums[0].amount).toBe("135120.00");
  });

  it("hides empty groups unless asked", () => {
    const onlyEmail = filterOrders(rows(), { view: "all", channel: "whatsapp" });
    expect(groupOrders(onlyEmail, "stage").map((g) => g.key)).toEqual(["requirement", "po_received"]);
    const withEmpty = groupOrders(onlyEmail, "stage", true);
    expect(withEmpty).toHaveLength(4);
    expect(withEmpty[1]).toMatchObject({ key: "quotation_sent", count: 0, sums: [] });
  });

  it("groups by next step and channel", () => {
    expect(groupOrders(rows(), "next_step").map((g) => [g.key, g.count])).toEqual([
      ["needs_you", 5],
      ["waiting_on_buyer", 1],
      ["on_track", 3],
    ]);
    expect(groupOrders(rows(), "channel").map((g) => [g.key, g.count])).toEqual([
      ["email", 7],
      ["whatsapp", 2],
    ]);
  });

  it("filters by view and search", () => {
    expect(filterOrders(rows(), { view: "needs_you" })).toHaveLength(5);
    expect(filterOrders(rows(), { view: "all", q: "cumin" }).map((r) => r.ref)).toEqual(["RFQ-0232"]);
    expect(filterOrders(rows(), { view: "all", q: "qt-26-102" }).map((r) => r.ref)).toEqual(["PO 4500-8812"]);
  });

  it("computes KPIs", () => {
    const k = computeKpis(rows(), winRateFixture);
    expect(k.open_requirements).toEqual({ count: 3, read_by_ai_today: 2 });
    expect(k.quotes_out).toMatchObject({ count: 3, viewed_by_buyer: 1, value: [{ amount: "235750.00", currency: "USD" }] });
    expect(k.pos_waiting_for_pi.count).toBe(2);
  });
});

describe("suggested quotation arithmetic", () => {
  it("every line is quantity × unit price and the total is the exact sum", () => {
    for (const o of rows()) {
      const q = o.analysis.quotation;
      if (!q) continue;
      for (const l of q.lines) {
        if (l.quantity && l.unit_price) expect(l.amount.amount).toBe(multiply(l.quantity.value, l.unit_price.amount));
      }
      expect(q.total.amount).toBe(add(q.lines.map((l) => l.amount.amount)));
      expect(o.value).toEqual(q.total);
    }
    const rfq = rows().find((o) => o.ref === "RFQ-0231")!;
    expect(rfq.analysis.quotation?.total.amount).toBe("98258.00");
    expect(rfq.analysis.fields.filter((f) => f.gap).map((f) => f.label)).toEqual(["Not stated"]);
  });
});

describe("orders mock adapter", () => {
  beforeEach(() => resetOrdersMock());

  it("creating a quotation drafts it for Approvals and moves the order", async () => {
    const before = await ordersApi.list({ view: "all", group_by: "stage" });
    const id = before.groups[0].items.find((r) => r.ref === "RFQ-0231")!.id;
    const res = await ordersApi.quotationDraft(id);
    expect(res.draft).toMatchObject({ kind: "quotation", ref: "QT-26-118" });
    expect(res.draft.approval_id).toMatch(/^apr-/);
    expect(res.order).toMatchObject({ ref: "QT-26-118", stage: "quotation_sent", previous_refs: ["RFQ-0231"], value_estimated: false });

    const after = await ordersApi.list({ view: "all", group_by: "stage" });
    expect(after.groups.find((g) => g.key === "requirement")!.count).toBe(2);
    expect(after.groups.find((g) => g.key === "quotation_sent")!.count).toBe(4);
    expect(after.kpis.open_requirements.count).toBe(2);

    await expect(ordersApi.quotationDraft(id)).rejects.toThrow(/already waiting/);
  });

  it("PI draft moves a PO to PI issued", async () => {
    const list = await ordersApi.list({ view: "all", group_by: "stage" });
    const po = list.groups.find((g) => g.key === "po_received")!.items[0];
    const res = await ordersApi.piDraft(po.id);
    expect(res.order.stage).toBe("pi_issued");
    expect(res.order.ref).toBe("PI/26-27/089");
    const detail = await ordersApi.get(po.id);
    expect(detail.drafts).toHaveLength(1);
  });

  it("message drafts keep the stage", async () => {
    const list = await ordersApi.list({ view: "all", group_by: "stage" });
    const qt = list.groups.find((g) => g.key === "quotation_sent")!.items[0];
    const res = await ordersApi.messageDraft(qt.id, "follow_up");
    expect(res.order.stage).toBe("quotation_sent");
    expect(res.draft.kind).toBe("message");
    await expect(ordersApi.messageDraft(qt.id, "nope")).rejects.toThrow();
  });

  it("saves view preferences", async () => {
    expect(await ordersApi.viewPreferences()).toEqual({ layout: "board", group_by: "stage", show_empty: false });
    await ordersApi.saveViewPreferences({ layout: "list", group_by: "channel", show_empty: true });
    expect(await ordersApi.viewPreferences()).toEqual({ layout: "list", group_by: "channel", show_empty: true });
  });

  it("404s unknown orders", async () => {
    await expect(ordersApi.get("nope")).rejects.toThrow(/not found/);
  });
});
