import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { fixtureId, resetSetupMocks } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { hasMissingMarkers, messageTemplatesMock as m, renderLocal, SAMPLE_VALUES, unfillableFields, unknownFields, usedFields, validateMessageTemplate } from "@/lib/api/message-templates";

beforeEach(() => resetSetupMocks());

describe("merge fields", () => {
  it("finds used, unknown and unfillable fields", () => {
    const src = "Hi {{ contact.name }}, {{ shipment.ref }} {% if shipment.vessel %}on {{ shipment.vessel }}{% endif %} {{ today }} {{ shipment.colour }}";
    expect(usedFields(src)).toEqual(["contact.name", "shipment.colour", "shipment.ref", "shipment.vessel", "today"]);
    expect(unknownFields(src)).toEqual(["shipment.colour"]);
    expect(unfillableFields("{{ invoice.ref }} {{ contact.name }}", "quotation")).toEqual(["invoice.ref"]);
  });
  it("renders if-blocks and missing markers", () => {
    const src = "Ship {{ shipment.ref }}{% if shipment.vessel %} on {{ shipment.vessel }}{% else %} (vessel to follow){% endif %}. BL {{ shipment.bl_number }}";
    const r = renderLocal(src, SAMPLE_VALUES);
    expect(r.text).toBe("Ship EXP-0418 (vessel to follow). BL [missing: shipment.bl_number]");
    expect(r.missing).toEqual(["shipment.bl_number"]);
    expect(hasMissingMarkers(r.text)).toBe(true);
    expect(renderLocal("{% if not shipment.vessel %}TBA{% endif %}", {}).text).toBe("TBA");
  });
  it("validates channels", () => {
    expect(validateMessageTemplate({ name: "x", body_template: "y", channel: "whatsapp", subject_template: "s" }).subject_template).toMatch(/Only email/);
    expect(validateMessageTemplate({ name: "x", body_template: "y", channel: "whatsapp", whatsapp_template_name: "advice" }).whatsapp_language).toMatch(/language/);
    expect(validateMessageTemplate({ name: "x", body_template: "{{ party.nam }}" }).body_template).toMatch(/party.nam/);
    expect(validateMessageTemplate({ name: "x", body_template: "y", channel: "whatsapp", whatsapp_parameters: ["shipment.eta", "bad"] }).whatsapp_parameters).toMatch(/bad/);
  });
});

describe("message templates mock adapter", () => {
  it("filters by purpose and channel", async () => {
    expect((await m.list({ purpose: "payment_reminder" })).items.map((t) => t.locale)).toEqual(["en", "es"]);
    expect((await m.list({ channel: "whatsapp" })).items).toHaveLength(1);
    expect((await m.mergeFields()).find((g) => g.group === "invoice")?.fields).toContain("invoice.due_date");
  });
  it("creates with unique names and checks fields", async () => {
    const t = await m.create({ name: "Booking request", purpose: "si_to_forwarder", body_template: "Please book {{ shipment.containers }} for {{ shipment.ref }}." });
    expect(t).toMatchObject({ channel: "email", purpose_label: "Shipping instructions to forwarder" });
    expect((await fails(m.create({ name: "booking request", body_template: "x" }))).code).toBe("name_taken");
    expect((await fails(m.create({ name: "Bad", body_template: "{{ shipment.colour }}" }))).code).toBe("unknown_fields");
  });
  it("renders for a record and reports missing values; refuses the wrong record kind", async () => {
    const si = await m.get(fixtureId(46, 2));
    const r = await m.render(si.id, { subject_type: "shipment", subject_id: fixtureId(99, 1) });
    expect(r.subject).toBe("Shipping instructions — EXP-0418 / MSCUBK2291044");
    expect(r.body).not.toMatch(/Vessel:/);
    expect(r.missing).toEqual([]);
    expect((await fails(m.render(si.id, { subject_type: "invoice", subject_id: fixtureId(99, 1) }))).code).toBe("wrong_subject");
    const wa = await m.render(fixtureId(46, 6), { subject_type: "shipment", subject_id: fixtureId(99, 1) });
    expect(wa.whatsapp_template).toEqual({ name: "shipment_advice_v2", language: "en", parameters: ["Katrin Vogel", "EXP-0418", "4 Jan 2027"] });
  });
  it("updates with versions and archives", async () => {
    const t = await m.get(fixtureId(46, 1));
    const u = await m.update(t.id, { description: "Sent with every quotation" }, etagOf(t));
    expect(u.version).toBe(2);
    expect((await fails(m.update(t.id, { description: "x" }, etagOf(t)))).status).toBe(412);
    await m.archive(u.id, etagOf(u));
    expect((await fails(m.update(u.id, { description: "y" }, etagOf({ version: 3 })))).code).toBe("subject_archived");
  });
});
