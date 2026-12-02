import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { callOp, setApiMode } from "@/lib/api/core";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { countryPacksMock as m, parameterTimelines, sortPacks, toggledCodes, valueOn } from "@/lib/api/country-packs";
import { PACK_PARAMETERS } from "@/lib/api/country-packs/fixtures";

beforeEach(() => resetSetupMocks());
afterEach(() => setApiMode(null));

describe("pack parameters", () => {
  it("finds the value in force on a date", () => {
    expect(valueOn(PACK_PARAMETERS.IN, "realisation_period_months", "2021-06-01")?.value).toBe("9");
    expect(valueOn(PACK_PARAMETERS.IN, "realisation_period_months", "2026-12-02")?.value).toBe("15");
  });
  it("builds timelines with history and announced changes", () => {
    const t = parameterTimelines(PACK_PARAMETERS.IN, "2026-12-02");
    const rodtep = t.find((x) => x.key === "rodtep_rate_chemicals_pct")!;
    expect(rodtep.current?.value).toBe("0.9");
    expect(rodtep.upcoming.map((p) => p.value)).toEqual(["1.1"]);
    expect(t.find((x) => x.key === "realisation_period_months")!.history.map((p) => p.value)).toEqual(["9"]);
  });
  it("toggles codes without the home pack and sorts", () => {
    expect(toggledCodes({ home: "IN", enabled: ["IN", "US", "EU"] }, "VN", true)).toEqual(["EU", "US", "VN"]);
    expect(toggledCodes({ home: "IN", enabled: ["IN", "US", "EU"] }, "US", false)).toEqual(["EU"]);
    expect(sortPacks([{ name: "Vietnam", home: false, enabled: false }, { name: "India", home: true, enabled: true }, { name: "Kenya", home: false, enabled: true }]).map((p) => p.name)).toEqual(["India", "Kenya", "Vietnam"]);
  });
});

describe("country packs mock adapter", () => {
  it("lists packs with current parameter counts", async () => {
    const l = await m.list();
    expect(l.home).toBe("IN");
    expect(l.items.find((i) => i.code === "IN")?.parameters).toBe(3);
    const d = await m.get("in");
    expect(d.parameters_list.filter((p) => p.current).map((p) => p.key).sort()).toEqual(["lut_validity", "realisation_period_months", "rodtep_rate_chemicals_pct"]);
  });
  it("enables destination packs with the backend's rules", async () => {
    const l = await m.setEnabled(["vn", "US"]);
    expect(l.enabled).toEqual(["IN", "VN", "US"]);
    expect((await fails(m.setEnabled(["IN"]))).code).toBe("pack_is_home");
    expect((await fails(m.setEnabled(["XX"]))).code).toBe("pack_not_found");
    setMockActor({ role: "finance" });
    expect((await fails(m.setEnabled([]))).status).toBe(403);
  });
  it("serves the generated operations with the contract's `codes` body", async () => {
    setApiMode("mock");
    const l = await callOp("set_workspace_country_packs", { body: { codes: ["KE"] } });
    expect(l.enabled).toEqual(["IN", "KE"]);
    expect((await callOp("list_country_packs")).enabled).toEqual(["IN", "KE"]);
  });
});
