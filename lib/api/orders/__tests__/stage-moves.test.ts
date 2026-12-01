import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/core";
import { ordersFixture } from "../fixtures";
import { filterOrders, groupOrders, moveInBoard } from "../grouping";
import { ordersApi, resetOrdersMock } from "../index";
import { stageBlocker, stageMoveRefusal } from "../stage-moves";
import type { OrdersBoard } from "../types";

const row = (ref: string) => {
  const o = ordersFixture().find((x) => x.ref === ref)!;
  return { ...o, stage_blocker: stageBlocker(o) };
};

describe("stage move guards", () => {
  it("allows the next stage when it drafts something for Approvals", () => {
    expect(stageMoveRefusal(row("RFQ-0231"), "quotation_sent")).toBeNull();
    expect(stageMoveRefusal(row("PO 4500-8812"), "pi_issued")).toBeNull();
    expect(stageMoveRefusal(row("RFQ-0231"), "requirement")).toBeNull();
  });

  it("refuses going backwards", () => {
    expect(stageMoveRefusal(row("QT-26-114"), "requirement")).toBe("Orders only move forward. Open QT-26-114 to draft a revision instead.");
    expect(stageMoveRefusal(row("PI/26-27/088"), "po_received")).toMatch(/only move forward/);
  });

  it("refuses skipping a step, naming the step", () => {
    expect(stageMoveRefusal(row("RFQ-0231"), "po_received")).toBe("RFQ-0231 can't skip Quotation sent. Draft the quotation first.");
    expect(stageMoveRefusal(row("QT-26-114"), "pi_issued")).toBe("QT-26-114 can't skip PO received. That needs the buyer's PO.");
  });

  it("a PO only comes from the buyer", () => {
    expect(stageMoveRefusal(row("QT-26-114"), "po_received")).toBe("The PO comes from the buyer. When it arrives, AI links it to QT-26-114.");
  });

  it("a requirement with an open question can't be quoted", () => {
    expect(stageMoveRefusal(row("RFQ-0229"), "quotation_sent")).toBe("RFQ-0229 can't be quoted yet: drawing · Bore tolerance on 6″ unclear.");
  });
});

describe("orders mock: PATCH /orders/{id} {stage}", () => {
  beforeEach(() => resetOrdersMock());

  it("moving a requirement to Quotation sent drafts the quotation for Approvals, never sends it", async () => {
    const res = await ordersApi.moveStage("ord-rfq-0231", "quotation_sent");
    expect(res.draft).toMatchObject({ kind: "quotation", ref: "QT-26-118", text: "Quotation QT-26-118 drafted · waiting in Approvals" });
    expect(res.draft?.approval_id).toMatch(/^apr-/);
    expect(res.order).toMatchObject({ stage: "quotation_sent", ref: "QT-26-118", status: { label: "Draft in Approvals" } });
    expect(res.order.dates.quote_valid_until).not.toBeNull();
    // Dropping on the stage it is already in drafts nothing more.
    resetOrdersMock();
    await ordersApi.quotationDraft("ord-rfq-0231");
    await expect(ordersApi.moveStage("ord-rfq-0231", "quotation_sent")).resolves.toMatchObject({ draft: null });
  });

  it("moving a PO to PI issued drafts the PI for Approvals", async () => {
    const res = await ordersApi.moveStage("ord-rfq-0204", "pi_issued");
    expect(res.draft).toMatchObject({ kind: "pi", ref: "PI/26-27/089", text: "Proforma invoice PI/26-27/089 drafted · waiting in Approvals" });
    expect(res.order.stage).toBe("pi_issued");
    expect(res.order.dates.advance_due).not.toBeNull();
  });

  it("refuses with a 409 and the same reason the board shows", async () => {
    const err = await ordersApi.moveStage("ord-rfq-0219", "requirement").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.message).toBe("Orders only move forward. Open QT-26-114 to draft a revision instead.");
    await expect(ordersApi.moveStage("ord-rfq-0229", "quotation_sent")).rejects.toThrow(/can't be quoted yet/);
    await expect(ordersApi.moveStage("ord-rfq-0219", "po_received")).rejects.toThrow(/comes from the buyer/);
    const list = await ordersApi.list({ view: "all", group_by: "stage" });
    expect(list.groups.find((g) => g.key === "requirement")!.count).toBe(3);
  });
});

describe("optimistic board move", () => {
  const board = (): OrdersBoard => {
    const rows = ordersFixture();
    return { group_by: "stage", groups: groupOrders(rows, "stage"), total: rows.length, kpis: {} as OrdersBoard["kpis"] };
  };

  it("moves the card and recomputes counts and sums", () => {
    const next = moveInBoard(board(), "ord-rfq-0231", "quotation_sent");
    expect(next.groups.map((g) => [g.key, g.count])).toEqual([
      ["requirement", 2],
      ["quotation_sent", 4],
      ["po_received", 2],
      ["pi_issued", 1],
    ]);
    expect(next.groups[1].sum_estimated).toBe(true);
  });

  it("keeps empty columns on a board that shows them", () => {
    const b = board();
    const onlyOne = { ...b, groups: groupOrders(filterOrders(ordersFixture(), { view: "all", q: "paracetamol" }), "stage", true) };
    const next = moveInBoard(onlyOne, "ord-rfq-0231", "quotation_sent", true);
    expect(next.groups.map((g) => g.count)).toEqual([0, 1, 0, 0]);
  });

  it("leaves a board without the order untouched", () => {
    const b = board();
    expect(moveInBoard(b, "nope", "pi_issued")).toBe(b);
  });
});

describe("search", () => {
  const rows = () => ordersFixture();
  it("matches reference (current or earlier), customer and product, ignoring case", () => {
    expect(filterOrders(rows(), { view: "all", q: "QT-26-111" }).map((r) => r.ref)).toEqual(["QT-26-111"]);
    expect(filterOrders(rows(), { view: "all", q: "rfq-0198" }).map((r) => r.ref)).toEqual(["PI/26-27/088"]);
    expect(filterOrders(rows(), { view: "all", q: "nordtex" }).map((r) => r.ref)).toEqual(["QT-26-114"]);
    expect(filterOrders(rows(), { view: "all", q: "cotton yarn" }).map((r) => r.ref)).toEqual(["QT-26-114", "QT-26-109"]);
    expect(filterOrders(rows(), { view: "all", q: "  " })).toHaveLength(9);
    expect(filterOrders(rows(), { view: "all", q: "zzz" })).toHaveLength(0);
  });
});
