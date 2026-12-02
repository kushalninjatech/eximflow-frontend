import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { lowersSequence, numberingMock as m, overflowsWidth, periodLabel, previewNext, previewSamples, renderNumber, templateError } from "@/lib/api/numbering";

beforeEach(() => resetSetupMocks());
const DEC = new Date("2026-12-02T09:00:00Z");

describe("numbering templates", () => {
  it("validates like the server", () => {
    expect(templateError("EXP-{seq:4}")).toBeNull();
    expect(templateError("EXP-{seq}")).toMatch(/width from 1 to 9/);
    expect(templateError("EXP-{num:4}")).toMatch(/Unknown placeholder\(s\): num/);
    expect(templateError("A{seq:2}{seq:2}")).toMatch(/exactly one/);
    expect(templateError("PI/{fy}/{seq:3}}")).toMatch(/Braces/);
    expect(templateError("{yy}")).toMatch(/at least 6/);
  });
  it("renders fiscal and calendar tokens", () => {
    expect(renderNumber("PI/{fy}/{seq:3}", 88, DEC, 4)).toBe("PI/26-27/088");
    expect(renderNumber("INV/{fyyyy}/{seq:4}", 7, DEC, 4)).toBe("INV/2026-27/0007");
    expect(renderNumber("INV/{fy}/{seq:4}", 7, DEC, 1)).toBe("INV/2026/0007");
    expect(renderNumber("QT-{yy}-{yyyy}-{seq:2}", 3, DEC, 4)).toBe("QT-26-2026-03");
    expect(periodLabel("fiscal_year", new Date("2027-03-31T00:00:00Z"), 4)).toBe("26-27");
  });
  it("restarts at 1 in a new period and previews samples", () => {
    expect(previewNext({ template: "PI/{fy}/{seq:3}", reset: "fiscal_year", next_value: 88, period_label: "25-26" }, DEC, 4)).toBe("PI/26-27/001");
    expect(previewNext({ template: "PI/{fy}/{seq:3}", reset: "fiscal_year", next_value: 88, period_label: "26-27" }, DEC, 4)).toBe("PI/26-27/088");
    expect(previewSamples("PI/{fy}/{seq:3}", "fiscal_year", 88, DEC, 4)).toEqual(["PI/26-27/088", "PI/26-27/089", "PI/27-28/001"]);
    expect(previewSamples("QT-{yy}-{seq:3}", "calendar_year", 5, DEC, 4)[2]).toBe("QT-27-001");
  });
  it("warns when lowering the counter or outgrowing the width", () => {
    expect(lowersSequence({ next_value: 419 }, 400)).toMatch(/400 to 418/);
    expect(lowersSequence({ next_value: 419 }, 500)).toBeNull();
    expect(overflowsWidth("PI/{seq:3}", 1000)).toBe(true);
  });
});

describe("numbering mock adapter", () => {
  it("lists every default series", async () => {
    const all = await m.list();
    expect(all.find((s) => s.key === "shipment")).toMatchObject({ template: "EXP-{seq:4}", next_value: 419 });
    expect(all.length).toBe(20);
  });
  it("saves a series with a version check and resets the period on a new reset rule", async () => {
    const pi = (await m.list()).find((s) => s.key === "proforma")!;
    const saved = await m.put("proforma", { template: "PI-{fyyyy}-{seq:4}", reset: "never" }, etagOf(pi));
    expect(saved).toMatchObject({ template: "PI-{fyyyy}-{seq:4}", period_label: null, next_value: 89, version: 2 });
    expect((await fails(m.put("proforma", { template: "PI-{seq:4}", reset: "never" }, etagOf(pi)))).status).toBe(412);
    expect((await fails(m.put("proforma", { template: "PI-{seq:0}", reset: "never" }))).fieldErrors.template).toMatch(/width/);
    expect((await fails(m.put("nope", { template: "NO-{seq:4}", reset: "never" }))).status).toBe(404);
    setMockActor({ role: "sales" });
    expect((await fails(m.put("proforma", { template: "PI-{seq:4}", reset: "never" }))).status).toBe(403);
  });
  it("previews the next number", async () => {
    expect((await m.preview("shipment")).next_number).toBe("EXP-0419");
  });
});
