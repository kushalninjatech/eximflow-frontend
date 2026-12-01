import { describe, expect, it } from "vitest";
import { overviewFixture } from "@/lib/api/automations/legacy/fixtures";
import { matchesAutomation } from "../automations-screen";

const names = (q: string) => overviewFixture().automations.filter((a) => matchesAutomation(a, q)).map((a) => a.name);

describe("automations search", () => {
  it("finds automations by name and by what they do", () => {
    expect(names("follow")).toContain("Follow-ups");
    expect(names("freight quotes")).toEqual(["Freight quotes"]);
    expect(names("document")).toEqual(expect.arrayContaining(["Document reading", "Document check"]));
    expect(names("")).toHaveLength(overviewFixture().automations.length);
    expect(names("zzz")).toEqual([]);
  });
});
