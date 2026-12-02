/**
 * Stand-in for the messages domain in mock mode: `list_communication_log` for a party (PTY-03j), built from the
 * party's own contacts so the log reads true. Registered only when no other module has registered the operation
 * (the inbox module's own mock replaces it when it lands). Synthetic, times relative to now.
 */
import { DAY, HOUR, fromNow, mockPage, mockResponse } from "@/lib/api/core/mock";
import type { Schema } from "@/lib/api/core/typed";
import { getParty } from "./state";
import { uid } from "./ids";

type Entry = Schema<"CommunicationEntry">;

export function communicationLog(partyId: string): Entry[] {
  let party;
  try {
    party = getParty(partyId);
  } catch {
    return [];
  }
  const contacts = party.contacts;
  if (!contacts.length) return [];
  const primary = contacts.find((c) => c.is_primary) ?? contacts[0];
  const wa = contacts.find((c) => c.whatsapp);
  const name = party.display_name ?? party.legal_name;
  const base = (i: number, e: Partial<Entry>): Entry => ({
    id: uid(`comm:${partyId}:${i}`),
    at: fromNow(-(i + 1) * 9 * HOUR),
    attachment_count: 0,
    channel: "email",
    contacts: [{ id: primary.id, name: primary.name }],
    direction: "inbound",
    from_address: primary.email,
    from_name: primary.name,
    outbox_item_id: null,
    party_id: partyId,
    preview: "",
    sent_by: null,
    status: null,
    status_label: "",
    subject: null,
    thread_id: uid(`thread:${partyId}:${i}`),
    ...e,
  });
  const out: Entry[] = [
    base(0, { subject: `Next order for ${name}`, preview: `Please send your proforma for the quantities below. We need delivery before the end of the month.`, attachment_count: 1 }),
    base(1, { direction: "outbound", from_name: null, from_address: null, subject: `RE: Next order for ${name}`, preview: "Thank you, the proforma is attached. Prices are valid for 14 days.", status: "sent", status_label: "Sent · approved by Asha Mehta", attachment_count: 1 }),
    base(3, { subject: "Shipping documents", preview: "Could you share the draft bill of lading before you submit it to the line?" }),
  ];
  if (wa)
    out.splice(1, 0, base(2, { channel: "whatsapp", contacts: [{ id: wa.id, name: wa.name }], from_name: wa.name, from_address: wa.whatsapp, subject: null, preview: "Truck reached the port gate, container is being stuffed now.", at: fromNow(-2 * DAY) }));
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const listCommunicationLogMock = ({ query }: { query?: { subject_type?: string; subject_id?: string; cursor?: string | null; limit?: number | null } }) =>
  mockResponse(query?.subject_type === "party" && query.subject_id ? mockPage(communicationLog(query.subject_id), { cursor: query.cursor, limit: query.limit ?? 20 }) : mockPage([], {}));
