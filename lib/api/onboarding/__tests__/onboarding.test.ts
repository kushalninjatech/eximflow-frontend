import { beforeEach, describe, expect, it } from "vitest";
import { etagFor } from "@/lib/api/core";
import { resetSetupMocks } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { bankAccountsMock } from "@/lib/api/bank-accounts";
import { integrationsMock } from "@/lib/api/integrations";
import { requiredDocuments } from "@/lib/api/rule-packs";
import { workspaceMock } from "@/lib/api/workspace";
import { canFinish, checklistLeft, currentStep, laneFacts, packsForLanes, progressPct, showChecklist, onboardingMock as m } from "@/lib/api/onboarding";
import { markMockFirst, resetMockOnboardingToNew } from "@/lib/api/onboarding/mock";

beforeEach(() => resetSetupMocks());

describe("onboarding", () => {
  it("reads step status from the real data", async () => {
    const s = await m.state();
    expect(Object.fromEntries(Object.entries(s.steps).map(([k, v]) => [k, v.status]))).toEqual({ company: "done", bank: "done", team: "done", import: "done", connect: "done", lanes: "done" });
    expect(showChecklist(s)).toBe(true);
    expect(checklistLeft(s)).toBe(1);
    markMockFirst("first_shipment");
    expect(showChecklist(await m.state())).toBe(false);
  });
  it("walks a new workspace through the wizard", async () => {
    resetMockOnboardingToNew();
    for (const a of (await bankAccountsMock.list()).items) await bankAccountsMock.archive(a.id, etagFor(a.version));
    await integrationsMock.disconnect("gmail");
    await integrationsMock.disconnect("whatsapp");
    let s = await m.state();
    expect(currentStep(s)).toBe("bank");
    expect(canFinish(s)).toBe(false);
    expect((await fails(m.update({ step: "bank", status: "skipped" }, etagFor(s.version)))).code).toBe("step_required");
    expect((await fails(m.update({ complete: true }, etagFor(s.version)))).code).toBe("steps_left");
    await bankAccountsMock.create({ label: "Main", bank_name: "Banco Itaú", account_holder: "Meridian Exports Ltda", country: "BR", currency: "BRL", account_number: "1234567890" });
    s = await m.update({ step: "connect", status: "skipped" }, etagFor(s.version));
    s = await m.update({ trade_lanes: [{ product_category: "chemicals", hs_prefix: "29", destination_country: "NL", incoterm: "CIF", transport_mode: "sea" }] }, etagFor(s.version));
    expect(currentStep(s)).toBe("ready");
    expect(progressPct(s)).toBe(100);
    s = await m.update({ complete: true }, etagFor(s.version));
    expect(s.completed_at).toBeTruthy();
    expect((await fails(m.update({ trade_lanes: [{ product_category: "chemicals", hs_prefix: "x", destination_country: "NL", incoterm: null, transport_mode: "sea" }] }, etagFor(s.version)))).status).toBe(422);
  });
  it("turns lanes into rule facts and packs to enable", async () => {
    const home = (await workspaceMock.get()).country;
    const lanes = (await m.state()).trade_lanes;
    expect(packsForLanes(lanes, home, ["EU", "US", "AE", "VN"])).toEqual(["AE", "EU", "US"]);
    const facts = laneFacts(lanes[0], home);
    expect(facts).toMatchObject({ origin_country: "IN", destination_country: "DE", hs_codes: ["290000"], product_categories: ["chemicals"] });
    expect(requiredDocuments(facts, []).length).toBe(0);
  });
});
