import { beforeEach, describe, expect, it } from "vitest";
import { rulePacksApi } from "@/lib/api/rule-packs/legacy";
import * as m from "@/lib/api/rule-packs/legacy/mock";
import { visibleRules } from "../pack-editor";

beforeEach(() => m.resetRulePacksMock());

describe("rule pack search", () => {
  it("finds packs by their own text and by their rules", async () => {
    expect((await rulePacksApi.list("korea")).map((p) => p.id)).toEqual(["rp-textiles-kr"]);
    // only a rule of the Korea pack mentions azo-free testing
    expect((await rulePacksApi.list("azo-free")).map((p) => p.id)).toEqual(["rp-textiles-kr"]);
    expect((await rulePacksApi.list("")).length).toBe(m.listPacks().length);
    expect(await rulePacksApi.list("zzz nothing")).toEqual([]);
  });

  it("shows matching rules in the editor, or all with a note when none match", async () => {
    const pack = await rulePacksApi.get("rp-dg-eu");
    const hit = visibleRules(pack.rules, "certificate");
    expect(hit.items.map(({ r }) => r.document)).toEqual(["UN packaging certificate", "Tank cleaning certificate", "Certificate of origin"]);
    expect(hit.note).toBe(`3 of ${pack.rules.length} rules match “certificate”`);
    // indexes point at the full rule list so editing opens the right rule
    expect(hit.items.map(({ i }) => pack.rules[i].document)).toEqual(hit.items.map(({ r }) => r.document));
    const none = visibleRules(pack.rules, "korea");
    expect(none.items).toHaveLength(pack.rules.length);
    expect(none.note).toMatch(/No rules in this pack mention “korea”/);
    expect(visibleRules(pack.rules, "").note).toBeNull();
  });
});
