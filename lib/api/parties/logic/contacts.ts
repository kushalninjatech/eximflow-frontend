/**
 * Contacts (PTY-03b, PTY-04). Backend rules (party_service.py, schemas/party.py):
 * - a contact needs an email, a phone or a WhatsApp number; phones are E.164 (`+` country code, 7–15 digits);
 * - one primary contact per party: making one primary clears the others; archiving the primary clears its flag
 *   (restoring it doesn't make it primary again);
 * - archived contacts are restored by owners and admins only (`records:archived`).
 */
import type { Channel, Contact, ContactCreate, ContactUpdate } from "../types";

export const E164 = /^\+[1-9]\d{6,14}$/;

/** "+49 40 1234-567" → "+49401234567"; "0049…" → "+49…". Returns null when it can't be E.164. */
export function toE164(raw: string): string | null {
  let v = raw.trim().replace(/[\s\-().]/g, "");
  if (v.startsWith("00")) v = `+${v.slice(2)}`;
  return E164.test(v) ? v : null;
}

const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const TLD = /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/;

/** Email shape check (backend `normalize_email`): returns it with the domain lower-cased, or null. */
export function normalizeEmail(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.length > 254 || text.split("@").length !== 2) return null;
  const [local, domain] = text.split("@");
  const labels = domain.split(".");
  if (!local || local.length > 64 || !LOCAL.test(local) || labels.length < 2 || !labels.every((l) => LABEL.test(l)) || !TLD.test(labels[labels.length - 1])) return null;
  return `${local}@${domain.toLowerCase()}`;
}

export type ContactIssueCode = "name_required" | "email_invalid" | "phone_invalid" | "whatsapp_invalid" | "unreachable" | "channel_without_value";
export interface ContactIssue {
  field: "name" | "email" | "phone" | "whatsapp" | "preferred_channel" | "_";
  code: ContactIssueCode;
}

/** The value a channel needs on the contact (portal needs nothing on the contact itself). */
export function channelValue(c: Pick<Contact, "email" | "phone" | "whatsapp">, channel: Channel): string | null {
  if (channel === "email") return c.email;
  if (channel === "phone") return c.phone;
  if (channel === "whatsapp") return c.whatsapp;
  return "portal";
}

/** Channels this contact can be reached on. */
export function reachableChannels(c: Pick<Contact, "email" | "phone" | "whatsapp">): Channel[] {
  return (["email", "whatsapp", "phone"] as const).filter((ch) => !!channelValue(c, ch));
}

/**
 * Validate and normalise a contact form (create, or an update merged onto the current contact). Phone numbers
 * are converted to E.164; the preferred channel must have a value.
 */
export function validateContact(input: ContactCreate | (ContactUpdate & Partial<Pick<Contact, "name">>)): { value: ContactCreate; issues: ContactIssue[] } {
  const issues: ContactIssue[] = [];
  const name = (input.name ?? "").trim();
  if (!name) issues.push({ field: "name", code: "name_required" });
  const out: ContactCreate = { ...(input as ContactCreate), name };
  if (input.email) {
    const e = normalizeEmail(input.email);
    if (e) out.email = e;
    else issues.push({ field: "email", code: "email_invalid" });
  }
  for (const f of ["phone", "whatsapp"] as const) {
    const raw = input[f];
    if (!raw) continue;
    const e = toE164(raw);
    if (e) out[f] = e;
    else issues.push({ field: f, code: f === "phone" ? "phone_invalid" : "whatsapp_invalid" });
  }
  if (!out.email && !out.phone && !out.whatsapp) issues.push({ field: "_", code: "unreachable" });
  if (out.preferred_channel && out.preferred_channel !== "portal" && !channelValue({ email: out.email ?? null, phone: out.phone ?? null, whatsapp: out.whatsapp ?? null }, out.preferred_channel)) {
    issues.push({ field: "preferred_channel", code: "channel_without_value" });
  }
  return { value: out, issues };
}

export const CONTACT_ISSUE_TEXT: Record<ContactIssueCode, string> = {
  name_required: "Enter the contact's name.",
  email_invalid: "This email address isn't valid.",
  phone_invalid: "Enter the phone number with its country code, like +49 40 1234567.",
  whatsapp_invalid: "Enter the WhatsApp number with its country code, like +971 50 1234567.",
  unreachable: "Add at least an email, phone or WhatsApp number.",
  channel_without_value: "Add the number or address for the preferred channel first.",
};

/** Apply "one primary per party" to a list after `id` became primary (used by the mock and optimistic updates). */
export function withPrimary<T extends Pick<Contact, "id" | "is_primary">>(contacts: readonly T[], id: string): T[] {
  return contacts.map((c) => ({ ...c, is_primary: c.id === id }));
}

/** Primary first, then by name; archived last. */
export function sortContacts<T extends Pick<Contact, "name" | "is_primary"> & { archived_at?: string | null }>(contacts: readonly T[]): T[] {
  return [...contacts].sort((a, b) => Number(!!a.archived_at) - Number(!!b.archived_at) || Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name));
}

export function primaryContact<T extends Pick<Contact, "is_primary"> & { archived_at?: string | null }>(contacts: readonly T[]): T | null {
  return contacts.find((c) => c.is_primary && !c.archived_at) ?? null;
}

/** "Jonas Albrecht" → "JA"; one word → first two letters. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
