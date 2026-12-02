import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";
import { ApiError } from "@/lib/api/core";
import { HOUR, DAY } from "@/lib/api/core/mock";
import { approvalLimitsFixture } from "@/lib/api/settings/fixtures";
import { approvalKind, assignmentRefusal, deadlineBucket, matchesSearch } from "@/lib/api/approvals/legacy/policy";
import { approveMock, assignMock, getApprovalMock, getViewPreferenceMock, resetApprovalsMock, saveViewPreferenceMock } from "@/lib/api/approvals/legacy/mock-state";
import { approvalsFixture } from "@/lib/api/approvals/legacy/fixtures";

beforeEach(() => {
  resetApprovalsMock();
  window.localStorage.clear();
});

const limits = approvalLimitsFixture();
const fx = () => approvalsFixture();
const byId = (id: string) => fx().find((a) => a.id === id)!;
const arjun = { id: "usr_arjun", name: "Arjun Rao", role: "ops" as const };
const neha = { id: "usr_neha", name: "Neha Shah", role: "docs" as const };
const vikram = { id: "usr_vikram", name: "Vikram Mehta", role: "finance" as const };
const rohan = { id: "usr_rohan", name: "Rohan Gupta", role: "viewer" as const };

describe("assignment guard", () => {
  it("maps approvals to approval-limit kinds", () => {
    expect(approvalKind(byId("apr-bl-0409"))).toBe("documents");
    expect(approvalKind(byId("apr-dg-0418"))).toBe("messages");
    expect(approvalKind(byId("apr-frt-0421"))).toBe("bookings");
    expect(approvalKind(byId("apr-pay-0384"))).toBe("payments");
  });

  it("allows unassigning and assigning within the role", () => {
    expect(assignmentRefusal(byId("apr-dg-0418"), null, limits)).toBeNull();
    expect(assignmentRefusal(byId("apr-frt-0421"), arjun, limits)).toBeNull();
    expect(assignmentRefusal(byId("apr-pay-0384"), vikram, limits)).toBeNull();
  });

  it("refuses viewers, the wrong kind, and money over the limit", () => {
    expect(assignmentRefusal(byId("apr-dg-0418"), rohan, limits)).toMatch(/Rohan Gupta has view-only access/);
    expect(assignmentRefusal(byId("apr-pay-0384"), arjun, limits)).toMatch(/Arjun Rao \(Logistics lead\) can’t approve payments/);
    expect(assignmentRefusal(byId("apr-frt-0421"), neha, limits)).toMatch(/can’t approve bookings/);
    const big = { ...byId("apr-frt-0421"), value: { amount: "120000.0000", currency: "USD" } };
    expect(assignmentRefusal(big, arjun, limits)).toBe("$120,000 is over Arjun’s approval limit of $100,000.");
    const eur = { ...byId("apr-frt-0421"), value: { amount: "1000.0000", currency: "EUR" } };
    expect(assignmentRefusal(eur, arjun, limits)).toMatch(/limit is in USD, this is in EUR/);
  });

  it("falls back to the role when limits aren’t loaded", () => {
    expect(assignmentRefusal(byId("apr-pay-0384"), arjun, [])).toBeNull();
    expect(assignmentRefusal(byId("apr-pay-0384"), rohan, [])).toMatch(/view-only/);
  });
});

describe("assign mock", () => {
  it("reassigns and unassigns without touching the decision", () => {
    expect(assignMock("apr-coa-0415", "usr_priya").assignee_id).toBe("usr_priya");
    expect(assignMock("apr-coa-0415", null).assignee_id).toBeNull();
    expect(getApprovalMock("apr-coa-0415").status).toBe("pending");
  });

  it("rejects with the same human reason as the board, as a 422", () => {
    try {
      assignMock("apr-pay-0384", "usr_arjun");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(422);
      expect((e as ApiError).problem.detail).toMatch(/can’t approve payments/);
    }
    expect(getApprovalMock("apr-pay-0384").assignee_id).toBe("usr_vikram");
  });

  it("refuses unknown people and resolved approvals", () => {
    expect(() => assignMock("apr-dg-0418", "usr_nobody")).toThrow(/active member/);
    approveMock("apr-dg-0418");
    expect(() => assignMock("apr-dg-0418", "usr_priya")).toThrow(/already approved/);
  });
});

describe("deadline buckets", () => {
  afterEach(() => resetLocaleContext());

  it("groups by expiry in tenant time", () => {
    setLocaleContext({ firstDayOfWeek: 1 }); // weeks start on Monday
    // Wednesday 2 Dec 2026, 10:00 IST
    const now = Date.parse("2026-12-02T04:30:00Z");
    expect(deadlineBucket(new Date(now - HOUR).toISOString(), now)).toBe("overdue");
    expect(deadlineBucket(new Date(now + 2 * HOUR).toISOString(), now)).toBe("today");
    expect(deadlineBucket(new Date(now + 2 * DAY).toISOString(), now)).toBe("week");
    expect(deadlineBucket("2026-12-06T17:00:00Z", now)).toBe("week"); // Sun 6 Dec, 22:30 IST
    expect(deadlineBucket("2026-12-06T19:00:00Z", now)).toBe("later"); // Mon 7 Dec, 00:30 IST
  });

  it("ends the week where the viewer's week ends", () => {
    setLocaleContext({ firstDayOfWeek: 7 }); // weeks start on Sunday (en-US, en-IN)
    const now = Date.parse("2026-12-02T04:30:00Z");
    expect(deadlineBucket("2026-12-05T17:00:00Z", now)).toBe("week"); // Sat 5 Dec, 22:30 IST
    expect(deadlineBucket("2026-12-06T04:30:00Z", now)).toBe("later"); // Sun 6 Dec starts the next week
  });
});

describe("search", () => {
  it("matches title, recipient and shipment ref, every word", () => {
    const all = fx();
    const hits = (q: string) => all.filter((a) => matchesSearch(a, q)).map((a) => a.id);
    expect(hits("")).toHaveLength(5);
    expect(hits("dg")).toEqual(["apr-dg-0418"]);
    expect(hits("bluewave")).toEqual(["apr-bl-0409", "apr-dg-0418"]);
    expect(hits("exp-0421")).toEqual(["apr-frt-0421"]);
    expect(hits("ravi exp-0418")).toEqual(["apr-dg-0418"]);
    expect(hits("ravi exp-0409")).toEqual([]);
  });
});

describe("view preference", () => {
  it("defaults to the list and remembers the chosen view", () => {
    expect(getViewPreferenceMock()).toEqual({ view: "list", board_group_by: "assignee" });
    saveViewPreferenceMock({ view: "board", board_group_by: "deadline" });
    expect(getViewPreferenceMock()).toEqual({ view: "board", board_group_by: "deadline" });
  });
});
