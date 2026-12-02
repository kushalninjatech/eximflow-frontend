/**
 * Message templates (MSG-02; backend `services/messaging/merge.py`): `{{ group.field }}` merge fields from a
 * fixed catalogue, `{% if shipment.vessel %}` blocks, missing values shown as `[missing: group.field]` (a
 * message that still carries one can't be sent). WhatsApp templates name an approved template + language.
 */
import type { Schema } from "@/lib/api/core/typed";
import type { Defaulted } from "@/lib/api/setup/adapter";
import { tSetup } from "@/lib/api/setup/copy";

export type MessageTemplate = Schema<"MessageTemplateRead">;
export type MessageTemplateCreate = Defaulted<Schema<"MessageTemplateCreate">, "channel" | "locale" | "purpose" | "whatsapp_parameters">;
export type MessageTemplateUpdate = Schema<"MessageTemplateUpdate">;
export type MessagePurpose = Schema<"MessagePurpose">;
export type MessageChannel = Schema<"MessageChannel">;
export type MergeFieldGroup = Schema<"MergeFieldGroup">;
export type RenderRequest = Schema<"TemplateRenderRequest">;
export type RenderResult = Schema<"TemplateRenderRead">;
export type SubjectType = Schema<"SubjectType">;

export const PURPOSE_LABELS: Record<MessagePurpose, string> = {
  quote_cover: "Quotation cover",
  si_to_forwarder: "Shipping instructions to forwarder",
  shipment_advice: "Shipment advice",
  payment_reminder: "Payment reminder",
  document_cover: "Documents cover",
  general: "General",
};

/** The record a purpose is usually sent from (the form's default for `subject_type`). */
export const PURPOSE_SUBJECT: Record<MessagePurpose, SubjectType | null> = {
  quote_cover: "quotation",
  si_to_forwarder: "shipment",
  shipment_advice: "shipment",
  payment_reminder: "invoice",
  document_cover: "document",
  general: null,
};

export const CATALOGUE: Record<string, readonly string[]> = {
  company: ["name", "country"],
  sender: ["name", "email"],
  contact: ["name"],
  party: ["name", "country"],
  shipment: ["ref", "customer", "incoterm", "incoterm_place", "pol", "pod", "booking_number", "vessel", "voyage", "etd", "eta", "containers", "bl_number"],
  sales_order: ["ref", "pi_number", "customer_po", "currency", "total"],
  quotation: ["ref", "currency", "total", "valid_until"],
  invoice: ["ref", "currency", "total", "outstanding", "due_date"],
  letter_of_credit: ["number", "currency", "amount", "expiry_date", "latest_shipment_date"],
  document: ["name", "number", "date"],
};

/** Groups each record fills (besides company, sender, contact and today). */
export const SUBJECT_GROUPS: Partial<Record<SubjectType, readonly string[]>> = {
  shipment: ["shipment", "party", "sales_order", "letter_of_credit"],
  sales_order: ["sales_order", "party"],
  quotation: ["quotation", "party"],
  invoice: ["invoice", "party"],
  party: ["party"],
  letter_of_credit: ["letter_of_credit"],
  document: ["document", "shipment", "party"],
  message_thread: ["party", "shipment"],
};

/** Groups every message can fill, whatever record it is sent from. */
export const ALWAYS_GROUPS = ["company", "sender", "contact"] as const;

export function catalogueGroups(): MergeFieldGroup[] {
  return Object.entries(CATALOGUE).map(([group, fields]) => ({ group, fields: fields.map((f) => `${group}.${f}`) }));
}

/** Merge fields a template reads: `group.field` and bare top-level names (`today`). */
export function usedFields(source: string): string[] {
  const out = new Set<string>();
  for (const m of source.matchAll(/\{\{\s*([a-z_]+)(?:\.([a-z_]+))?[^}]*\}\}/g)) out.add(m[2] ? `${m[1]}.${m[2]}` : m[1]);
  for (const m of source.matchAll(/\{%-?\s*(?:if|elif)\s+(?:not\s+)?([a-z_]+)(?:\.([a-z_]+))?/g)) out.add(m[2] ? `${m[1]}.${m[2]}` : m[1]);
  return [...out].sort();
}

export function unknownFields(source: string): string[] {
  return usedFields(source).filter((f) => {
    if (f === "today") return false;
    const [g, field] = f.split(".");
    return !field || !CATALOGUE[g]?.includes(field);
  });
}

/** Fields the chosen record kind can never fill (they'd always be `[missing: …]`). */
export function unfillableFields(source: string, subject: SubjectType | null | undefined): string[] {
  if (!subject) return [];
  const groups = new Set<string>([...ALWAYS_GROUPS, ...(SUBJECT_GROUPS[subject] ?? [])]);
  return usedFields(source).filter((f) => f !== "today" && !groups.has(f.split(".")[0]));
}

export const MISSING = (field: string) => `[missing: ${field}]`;

/**
 * Render against sample values (MSG-02 live preview): `{% if x %}…{% endif %}` keeps or drops its block,
 * missing values render as the visible marker and are reported.
 */
export function renderLocal(source: string, values: Record<string, string | null | undefined>): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const has = (k: string) => values[k] !== undefined && values[k] !== null && values[k] !== "";
  let text = source;
  for (let i = 0; i < 5 && /\{%-?\s*if/.test(text); i++) {
    text = text.replace(/\{%-?\s*if\s+(not\s+)?([a-z_.]+)\s*-?%\}((?:(?!\{%-?\s*if)[\s\S])*?)(?:\{%-?\s*else\s*-?%\}((?:(?!\{%-?\s*if)[\s\S])*?))?\{%-?\s*endif\s*-?%\}\n?/g, (_, not: string | undefined, key: string, yes: string, no = "") => ((not ? !has(key) : has(key)) ? yes : no));
  }
  text = text.replace(/\{\{\s*([a-z_.]+)\s*\}\}/g, (_, key: string) => {
    if (has(key)) return String(values[key]);
    missing.add(key);
    return MISSING(key);
  });
  return { text, missing: [...missing].sort() };
}

export function hasMissingMarkers(text: string): boolean {
  return /\[missing: [a-z_.]+\]/.test(text);
}

/** Form check mirroring the server (`MESSAGE_TEMPLATES` copy). */
export function validateMessageTemplate(v: Partial<MessageTemplateCreate>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.name?.trim()) e.name = tSetup("logic.messages.name");
  if (!v.body_template?.trim()) e.body_template = tSetup("logic.messages.body");
  const channel = v.channel ?? "email";
  if (channel !== "email" && v.subject_template) e.subject_template = tSetup("logic.messages.subject_email");
  const unknown = unknownFields(`${v.subject_template ?? ""}\n${v.body_template ?? ""}`);
  if (unknown.length) e.body_template = tSetup("logic.messages.unknown", { fields: unknown.join(", ") });
  if (channel === "whatsapp") {
    if (v.whatsapp_template_name && !/^[a-z0-9_]{1,512}$/.test(v.whatsapp_template_name)) e.whatsapp_template_name = tSetup("logic.messages.wa_name");
    if (v.whatsapp_template_name && !v.whatsapp_language) e.whatsapp_language = tSetup("logic.messages.wa_language");
    const badParam = (v.whatsapp_parameters ?? []).find((p) => !/^[a-z_]+\.[a-z_]+$/.test(p) || unknownFields(`{{ ${p} }}`).length);
    if (badParam) e.whatsapp_parameters = tSetup("logic.messages.wa_param", { field: badParam });
  }
  return e;
}

/** Sample values for previews (synthetic shipment to a German buyer). */
export const SAMPLE_VALUES: Record<string, string> = {
  today: "2 Dec 2026",
  "company.name": "Meridian Exports",
  "company.country": "India",
  "sender.name": "Arjun Mehta",
  "sender.email": "arjun@meridian.example",
  "contact.name": "Katrin Vogel",
  "party.name": "Hanseatic Chemie GmbH",
  "party.country": "Germany",
  "shipment.ref": "EXP-0418",
  "shipment.customer": "Hanseatic Chemie GmbH",
  "shipment.incoterm": "CIF",
  "shipment.incoterm_place": "Hamburg",
  "shipment.pol": "Nhava Sheva",
  "shipment.pod": "Hamburg",
  "shipment.booking_number": "MSCUBK2291044",
  "shipment.etd": "9 Dec 2026",
  "shipment.eta": "4 Jan 2027",
  "shipment.containers": "2 × 20' DV",
  "sales_order.ref": "SO/26-27/0096",
  "sales_order.pi_number": "PI/26-27/088",
  "sales_order.customer_po": "HC-PO-77120",
  "sales_order.currency": "USD",
  "sales_order.total": "48,600.00",
  "quotation.ref": "QT-26-114",
  "quotation.currency": "USD",
  "quotation.total": "48,600.00",
  "quotation.valid_until": "16 Dec 2026",
  "invoice.ref": "INV/26-27/0212",
  "invoice.currency": "USD",
  "invoice.total": "48,600.00",
  "invoice.outstanding": "34,020.00",
  "invoice.due_date": "8 Feb 2027",
};
