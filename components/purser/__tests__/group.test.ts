import { describe, expect, it } from "vitest";
import { groupConversations } from "@/components/purser/group";

const H = 3_600_000;

describe("groupConversations", () => {
  it("groups by today (tenant zone), this week and earlier, newest first", () => {
    // 2026-12-01 10:00 IST
    const now = Date.parse("2026-12-01T04:30:00Z");
    const at = (ms: number) => new Date(now + ms).toISOString();
    const groups = groupConversations(
      [
        { id: "a", title: "A", updated_at: at(-2 * H) },
        { id: "b", title: "B", updated_at: at(-11 * H) }, // 23:00 IST the day before
        { id: "c", title: "C", updated_at: at(-10 * 24 * H) },
        { id: "d", title: "D", updated_at: at(-5 * 60_000) },
      ],
      now,
      "Asia/Kolkata",
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Today", ["d", "a"]],
      ["This week", ["b"]],
      ["Earlier", ["c"]],
    ]);
  });

  it("drops empty groups", () => {
    expect(groupConversations([])).toEqual([]);
  });
});
