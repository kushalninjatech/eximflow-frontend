import { beforeEach, describe, expect, it } from "vitest";
import { onboardingApi, resetOnboardingMock } from "@/lib/api/onboarding/legacy";
import { CANNED_HEADERS, countDuplicates, mappingSummary, parseCsv, parseCsvLine, proposeMapping, targetsFor, validateMapping } from "@/lib/api/onboarding/legacy/mapping";

describe("AI column mapping (mock)", () => {
  it("maps the canned party sheet: 11 of 12, Notify needs a choice", () => {
    const cols = proposeMapping(CANNED_HEADERS.parties.headers, "parties");
    const by = Object.fromEntries(cols.map((c) => [c.column, c]));
    expect(by["Company Name"]).toMatchObject({ target: "legal_name", confidence: 0.99, status: "mapped" });
    expect(by["Contact Person"]).toMatchObject({ target: "primary_contact", confidence: 0.96 });
    expect(by["Mob / WhatsApp"]).toMatchObject({ target: "whatsapp", confidence: 0.93 });
    expect(by["Port"]).toMatchObject({ target: "default_port", confidence: 0.91 });
    expect(by["Notify"]).toMatchObject({ status: "needs_choice", target: null, options: ["notify_party", "alert_contact"] });
    const s = mappingSummary(cols, targetsFor("parties"), 3, "parties");
    expect(s.headline).toBe("Mapped 11 of 12 columns.");
    expect(s.detail).toContain("“Notify” could be the notify party or a contact for alerts");
    expect(s.detail).toContain("3 rows look like duplicates of existing parties.");
  });

  it("flags ambiguous product weight and unknown columns", () => {
    const cols = proposeMapping(["Item Description", "Weight (kg)", "Colour"], "products");
    expect(cols[0].target).toBe("description");
    expect(cols[1]).toMatchObject({ status: "needs_choice", options: ["net_weight", "gross_weight"] });
    expect(cols[2]).toMatchObject({ status: "unmapped", target: null });
  });

  it("parses CSV headers with quotes and counts duplicates", () => {
    expect(parseCsvLine('"Company, Name",Country,"Say ""hi"""')).toEqual(["Company, Name", "Country", 'Say "hi"']);
    const p = parseCsv("﻿Company Name,Country\nAcme Trading,DE\nAcme Trading,DE\nBusan Textile Co.,KR\n");
    expect(p.headers).toEqual(["Company Name", "Country"]);
    expect(p.rows).toHaveLength(3);
    expect(countDuplicates(p.rows, ["Busan Textile Co."])).toBe(2);
  });

  it("blocks confirm until choices are made and targets are unique", () => {
    const targets = targetsFor("parties");
    const cols = proposeMapping(["Company Name", "Party Name", "Notify"], "parties");
    let errs = validateMapping(cols, {}, targets);
    expect(errs.some((e) => e.includes("Pick what “Notify” maps to"))).toBe(true);
    expect(errs.some((e) => e.includes("both map to Legal name"))).toBe(true);
    errs = validateMapping(cols, { Notify: "notify_party", "Party Name": null }, targets);
    expect(errs).toEqual([]);
    expect(validateMapping(proposeMapping(["Country"], "parties"), {}, targets)).toEqual(["Map a column to Legal name; every row needs one."]);
  });
});

describe("onboarding mock adapter", () => {
  beforeEach(() => resetOnboardingMock());

  it("reads the header row of an uploaded CSV in the browser", async () => {
    const file = new File(["Company Name,E-mail,Notify\nAcme Trading,a@acme.example,x\n"], "parties.csv", { type: "text/csv" });
    const p = await onboardingApi.uploadImport(file, "parties");
    expect(p.row_count).toBe(1);
    expect(p.columns.map((c) => c.column)).toEqual(["Company Name", "E-mail", "Notify"]);
    expect(p.columns[0].sample).toBe("Acme Trading");
    const r = await onboardingApi.confirmMapping(p.id, { "Company Name": "legal_name", "E-mail": "contact_email", Notify: "notify_party" });
    expect(r.imported).toBe(1);
  });

  it("uses canned headers for xlsx", async () => {
    const p = await onboardingApi.uploadImport(new File(["x"], "parties_2026.xlsx"), "parties");
    expect(p.row_count).toBe(146);
    expect(p.columns).toHaveLength(12);
  });

  it("connects a channel", async () => {
    const c = await onboardingApi.connect("whatsapp");
    expect(c.status).toBe("connected");
    expect((await onboardingApi.connections()).find((x) => x.provider === "whatsapp")?.status).toBe("connected");
  });
});
