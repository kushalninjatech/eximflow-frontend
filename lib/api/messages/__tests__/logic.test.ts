import { describe, expect, it } from "vitest";
import {
  UNDO_WINDOW_MS,
  blockingIssues,
  canUndo,
  composerIssues,
  hasMissingMarker,
  renderTemplate,
  sortRecipients,
  statusAt,
  syntaxError,
  templateIssues,
  templatesFor,
  toMessageCreate,
  undoRemainingMs,
  undoUntil,
  unknownFields,
  usedFields,
} from "../logic";
import { templatesSeed } from "../seed";
import type { AttachmentOption, ComposerDraft, RecipientOption } from "../types";

const NOW = Date.parse("2026-12-02T06:00:00Z");
const iso = (ms: number) => new Date(NOW + ms).toISOString();

describe("merge templates", () => {
  const values = {
    contact: { name: "Jonas" },
    shipment: { ref: "EXP-0418", vessel: "Hamburg Express", voyage: "047W", bl_number: null },
    today: "2026-12-02",
  };

  it("fills fields, marks missing ones and never invents a value", () => {
    const r = renderTemplate("Dear {{ contact.name }}, {{ shipment.ref }} on {{shipment.vessel}} · BL {{ shipment.bl_number }} · {{ today }}", values);
    expect(r.text).toBe("Dear Jonas, EXP-0418 on Hamburg Express · BL [missing: shipment.bl_number] · 2026-12-02");
    expect(r.missing).toEqual(["shipment.bl_number"]);
    expect(hasMissingMarker(r.text)).toBe(true);
  });

  it("leaves out what isn't there with if / elif / else / not, nested, dropping the newline after a tag", () => {
    const src = "A\n{% if shipment.bl_number %}BL {{ shipment.bl_number }}\n{% elif shipment.vessel %}Vessel {{ shipment.vessel }}\n{% else %}Nothing\n{% endif %}{% if not shipment.eta %}{% if contact.name %}No ETA for {{ contact.name }}{% endif %}{% endif %}";
    const r = renderTemplate(src, values);
    expect(r.text).toBe("A\nVessel Hamburg Express\nNo ETA for Jonas");
    expect(r.missing).toEqual([]);
  });

  it("finds used and unknown fields and syntax errors (what the backend refuses on save)", () => {
    expect(usedFields("{{ shipment.ref }} {% if invoice.total %}{{ today }}{% endif %}")).toEqual(["shipment.ref", "today", "invoice.total"]);
    expect(unknownFields("{{ shipment.colour }} {{ party.name }} {{ weather }}", "{{ today }}")).toEqual(["shipment.colour", "weather"]);
    expect(syntaxError("{% if a.b %}x")).toBe("if without endif");
    expect(syntaxError("{% endif %}")).toBe("endif without if");
    expect(syntaxError("{% else %}")).toBe('"else" outside an if block');
    expect(syntaxError("Hello {{ contact.name")).toBe("unclosed merge field");
    expect(syntaxError("{% if party.name %}{{ party.name }}{% endif %}")).toBeNull();
  });

  it("checks a template the way the API will before saving", () => {
    const base = { name: "X", channel: "email" as const, body_template: "Hi {{ contact.name }}", subject_template: null, whatsapp_template_name: null, whatsapp_language: null, whatsapp_parameters: [] };
    expect(templateIssues(base)).toEqual([]);
    expect(templateIssues({ ...base, channel: "whatsapp", subject_template: "S" }).map((i) => i.code)).toContain("email_only_subject");
    expect(templateIssues({ ...base, whatsapp_template_name: "reminder_v1" }).map((i) => i.code)).toContain("whatsapp_needs_language");
    expect(templateIssues({ ...base, whatsapp_parameters: ["invoice.ref", "invoice.colour"] })).toContainEqual({ field: "whatsapp_parameters", code: "unknown_fields", fields: ["invoice.colour"] });
    expect(templateIssues({ ...base, name: "Shipment advice" }, ["shipment ADVICE"]).map((i) => i.code)).toContain("name_taken");
    expect(templateIssues({ ...base, name: "", body_template: "" }).map((i) => i.code)).toEqual(["required", "required"]);
  });

  it("offers live templates for the channel, record-specific ones first", () => {
    const list = templatesFor(templatesSeed(), "email", "shipment");
    expect(list.every((t) => t.channel === "email" && !t.archived_at && (!t.subject_type || t.subject_type === "shipment"))).toBe(true);
    expect(list[list.length - 1].subject_type).toBeNull();
    expect(templatesFor(templatesSeed(), "whatsapp", "invoice").map((t) => t.name)).toEqual(["Payment reminder (WhatsApp)", "Quick update (WhatsApp)"]);
  });
});

describe("composer checks", () => {
  const jonas: RecipientOption = { id: "c1", name: "Jonas", role: null, email: "j@x.example", whatsapp: null, firstContact: false, lastWhatsAppAt: null };
  const omar: RecipientOption = { id: "c2", name: "Omar", role: null, email: null, whatsapp: "+97150", firstContact: true, lastWhatsAppAt: iso(-3 * 3_600_000) };
  const quiet: RecipientOption = { ...omar, id: "c3", firstContact: false, lastWhatsAppAt: iso(-30 * 3_600_000) };
  const pdf: AttachmentOption = { id: "d1", name: "Invoice", filename: "i.pdf", mimeType: "application/pdf", sizeBytes: 100_000, archived: false, current: true };
  const zip: AttachmentOption = { ...pdf, id: "d2", mimeType: "application/zip" };
  const old: AttachmentOption = { ...pdf, id: "d3", current: false };
  const big: AttachmentOption = { ...pdf, id: "d4", sizeBytes: 21 * 2 ** 20 };
  const draft = (over: Partial<ComposerDraft> = {}): ComposerDraft => ({
    subject: { type: "shipment", id: "s1" },
    channel: "email",
    partyId: "p1",
    contactIds: ["c1"],
    templateId: null,
    subjectLine: "Hello",
    body: "Body",
    documentIds: [],
    sendAt: null,
    confirmFirstContact: false,
    ...over,
  });
  const ctx = { recipients: [jonas, omar, quiet], attachments: [pdf, zip, old, big], now: NOW };
  const codes = (d: ComposerDraft, extra = {}) => composerIssues(d, { ...ctx, ...extra }).map((i) => i.code);

  it("passes a plain email", () => {
    expect(codes(draft())).toEqual([]);
  });

  it("needs a party, recipients with an address on the channel and a body", () => {
    expect(codes(draft({ partyId: null, contactIds: [] }))).toEqual(["no_party", "no_recipients"]);
    expect(codes(draft({ contactIds: ["c2"] }))).toContain("recipient_no_address");
    expect(codes(draft({ body: " " }))).toContain("body_required");
  });

  it("uses the rendered template body until the person edits it, and blocks missing merge fields", () => {
    expect(codes(draft({ body: null }), { renderedBody: "Hi [missing: shipment.vessel]", renderedMissing: ["shipment.vessel"] })).toEqual(["missing_merge_fields"]);
    expect(codes(draft({ body: "Edited [missing: shipment.vessel]" }), { renderedMissing: ["shipment.vessel"] })).toContain("missing_merge_fields");
    const issue = composerIssues(draft({ body: "ok", subjectLine: "[missing: shipment.ref]" }), ctx).find((i) => i.code === "missing_merge_fields");
    expect(issue).toEqual({ code: "missing_merge_fields", fields: ["subject"] });
  });

  it("applies WhatsApp's rules: one contact, no subject, one file of an accepted type, the 24-hour window, caption length", () => {
    const wa = (over: Partial<ComposerDraft>) => draft({ channel: "whatsapp", subjectLine: null, contactIds: ["c2"], confirmFirstContact: true, ...over });
    expect(codes(wa({}))).toEqual([]);
    expect(codes(wa({ contactIds: ["c2", "c3"] }))).toContain("whatsapp_one_contact");
    expect(codes(wa({ subjectLine: "Hi" }))).toContain("whatsapp_no_subject");
    expect(codes(wa({ documentIds: ["d1", "d1"] }))).toContain("whatsapp_one_file");
    expect(codes(wa({ documentIds: ["d2"] }))).toContain("whatsapp_file_type");
    expect(codes(wa({ documentIds: ["d1"], body: "x".repeat(1025) }))).toContain("whatsapp_caption_too_long");
    expect(composerIssues(wa({ contactIds: ["c3"] }), ctx)).toContainEqual({ code: "whatsapp_window_closed", withFile: false });
    expect(codes(wa({ contactIds: ["c3"] }), { template: { channel: "whatsapp", whatsapp_template_name: "payment_reminder_v2" } })).toEqual([]);
    expect(composerIssues(wa({ contactIds: ["c3"], documentIds: ["d1"] }), { ...ctx, template: { channel: "whatsapp", whatsapp_template_name: "t" } })).toContainEqual({ code: "whatsapp_window_closed", withFile: true });
  });

  it("checks attachments, schedule and first contact (which only needs a confirmation)", () => {
    expect(codes(draft({ documentIds: ["d3"] }))).toContain("attachment_superseded");
    expect(codes(draft({ documentIds: ["d4"] }))).toContain("attachments_too_large");
    expect(codes(draft({ sendAt: iso(-60_000) }))).toContain("send_at_past");
    expect(codes(draft({ sendAt: iso(31 * 86_400_000) }))).toContain("send_at_far");
    expect(codes(draft({ sendAt: iso(86_400_000) }))).toEqual([]);
    const first = composerIssues(draft({ channel: "whatsapp", subjectLine: null, contactIds: ["c2"] }), ctx);
    expect(first).toEqual([{ code: "first_contact_unconfirmed", contactIds: ["c2"] }]);
    expect(blockingIssues(first)).toEqual([]);
    expect(codes(draft(), { template: { channel: "whatsapp", whatsapp_template_name: null } })).toContain("template_channel");
  });

  it("builds the send body, only with what the person set", () => {
    const body = toMessageCreate(draft({ subjectLine: null, body: null, templateId: "t1" }));
    expect(body).toEqual({ subject_type: "shipment", subject_id: "s1", channel: "email", party_id: "p1", contact_ids: ["c1"], template_id: "t1", document_ids: [], send_at: null, confirm_first_contact: false });
    expect(() => toMessageCreate(draft({ partyId: null }))).toThrow();
    expect(sortRecipients([omar, quiet, jonas], "whatsapp").map((r) => r.id)).toEqual(["c3", "c2", "c1"]);
  });
});

describe("outbound status and undo", () => {
  it("is queued in the undo window, scheduled before send_at, then sent; cancelled stays", () => {
    const m = { status: "queued" as const, send_at: null, undo_until: iso(20_000) };
    expect(statusAt(m, NOW)).toBe("queued");
    expect(statusAt(m, NOW + 25_000)).toBe("sent");
    expect(statusAt({ ...m, send_at: iso(3_600_000), undo_until: iso(3_600_000) }, NOW)).toBe("scheduled");
    expect(statusAt({ ...m, status: "cancelled" }, NOW + 99_999)).toBe("cancelled");
    expect(undoRemainingMs(m, NOW)).toBe(20_000);
    expect(undoRemainingMs({ ...m, status: "sent" }, NOW)).toBe(0);
    expect(canUndo(m, NOW)).toBe(true);
    expect(canUndo(m, NOW + 21_000)).toBe(false);
  });

  it("keeps the undo window, or send_at when later", () => {
    expect(undoUntil(NOW, null)).toBe(iso(UNDO_WINDOW_MS));
    expect(undoUntil(NOW, iso(10_000))).toBe(iso(UNDO_WINDOW_MS));
    expect(undoUntil(NOW, iso(3_600_000))).toBe(iso(3_600_000));
  });
});
