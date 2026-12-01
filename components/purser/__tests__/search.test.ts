import { beforeEach, describe, expect, it } from "vitest";
import { purserApi, resetPurserMock } from "@/lib/api/purser/legacy";

beforeEach(() => resetPurserMock());

describe("purser history search", () => {
  it("finds conversations by title", async () => {
    const r = await purserApi.conversations("price list");
    expect(r.map((c) => c.title)).toEqual(["Draft January price list"]);
    expect(r[0].snippet).toBeUndefined();
  });

  it("finds conversations by what was said, with a snippet", async () => {
    const r = await purserApi.conversations("northern star");
    expect(r.map((c) => c.title)).toEqual(["What could miss the vessel?"]);
    expect(r[0].snippet?.toLowerCase()).toContain("northern star");
  });

  it("lists everything without a query and nothing for a miss", async () => {
    expect((await purserApi.conversations()).length).toBeGreaterThan(2);
    expect(await purserApi.conversations("zzz nothing")).toEqual([]);
  });
});
