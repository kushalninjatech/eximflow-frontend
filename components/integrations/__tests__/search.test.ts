import { describe, expect, it } from "vitest";
import { integrationsFixture } from "@/lib/api/integrations/legacy/fixtures";
import { matchesIntegration } from "../view";

const names = (q: string) => integrationsFixture().filter((i) => matchesIntegration(i, q)).map((i) => i.name);

describe("integrations search", () => {
  it("finds apps by name, category and what they do", () => {
    expect(names("gmail")[0]).toBe("Gmail");
    expect(names("google drive")).toEqual(["Google Drive"]);
    expect(names("messaging")).toEqual(expect.arrayContaining(["Gmail", "WhatsApp Business"]));
    expect(names("messaging")).not.toContain("Container tracking");
    expect(names("tally")).toContain("Tally Prime · local connector");
    expect(names("")).toHaveLength(integrationsFixture().length);
    expect(names("zzz nothing")).toEqual([]);
  });
});
