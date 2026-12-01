// Synthetic demo data only (CLAUDE.md rule 5). Times are relative to now.
import { DAY, HOUR, MIN, fromNow } from "@/lib/api/core/mock";
import type { InboxFilter, LinkTarget, ThreadDetail, ThreadFields, ThreadRow } from "./types";

/** Six threads from the design canvas "5 · Inbox (email + WhatsApp)". */
export function threadsFixture(): ThreadDetail[] {
  return [
    {
      id: "th-po-4500-2231",
      channel: "email",
      from: "Rhein Chemie Handel GmbH",
      subject: "PO 4500-2231 · ethyl acetate for January",
      last_at: fromNow(-7 * MIN),
      unread: true,
      tag: { kind: "new_order", label: "New order" },
      link: null,
      unlinked_label: "New shipment draft",
      status: "needs_action",
      follow_up_at: null,
      summary: {
        head: "Purchase order recognised.",
        text: "Matched to Rhein Chemie and drafted a new shipment with the PO lines. Nothing is created until you confirm.",
      },
      facts: [
        { key: "PO", value: "4500-2231", confidence: 0.99 },
        { key: "Qty", value: "160 drums", confidence: 0.98 },
        { key: "Incoterm", value: "CIF Hamburg", confidence: 0.97 },
        { key: "Ship by", value: "20 Jan", confidence: 0.94 },
        { key: "Payment", value: "CAD", confidence: 0.86 },
      ],
      actions: [
        { id: "create-shipment", label: "Create shipment", primary: true, kind: "open", href: "/shipments?new=1" },
        { id: "open-orders", label: "Open in Orders", primary: false, kind: "open", href: "/orders" },
        { id: "open-pi", label: "Open draft PI", primary: false, kind: "open", href: "/documents" },
      ],
      security: { status: "clear" },
      party: { name: "Rhein Chemie Handel GmbH · Hamburg", note: "Buyer since 2024 · 6 shipments · prefers documents as one PDF pack" },
      attachments: [{ id: "att-po-4500-2231", name: "PO_4500-2231.pdf", pages: 2 }],
      messages: [
        {
          id: "m-po-1",
          direction: "in",
          author: "Jonas Weber",
          body: "Dear Priya,\n\nPlease find attached our purchase order 4500-2231 for 160 drums of ethyl acetate, CIF Hamburg, shipment by 20 January. Payment terms as before, CAD.\n\nBest regards,\nJonas Weber, Procurement",
          at: fromNow(-7 * MIN),
        },
      ],
      drafts: [],
    },
    {
      id: "th-bl-0409",
      channel: "email",
      from: "BlueWave Logistics",
      subject: "RE: EXP-0409 BL draft v2",
      last_at: fromNow(-19 * MIN),
      unread: true,
      tag: { kind: "action", label: "3 findings" },
      link: { kind: "shipment", id: "EXP-0409", label: "EXP-0409", line: "Busan Textile Co. · INMAA → KRPUS" },
      status: "needs_action",
      follow_up_at: null,
      summary: {
        head: "BL draft v2 filed and checked.",
        text: "2 blocking mismatches and 1 warning against the invoice and buyer master. The correction request is waiting in Approvals.",
      },
      facts: [
        { key: "BL", value: "EGLV 0904 1187 2215", confidence: 0.99 },
        { key: "Vessel", value: "EVER LUCID 112E", confidence: 0.97 },
        { key: "Containers", value: "2 × 40′ HC", confidence: 0.98 },
      ],
      actions: [
        { id: "review-findings", label: "Review findings", primary: true, kind: "open", href: "/documents/doc-bl-0409" },
        { id: "approve-correction", label: "Approve correction", primary: false, kind: "open", href: "/approvals" },
      ],
      security: { status: "clear" },
      party: { name: "BlueWave Logistics · forwarder", note: "Usually replies within 2 h on email, faster on WhatsApp" },
      attachments: [{ id: "att-bl-0409", name: "BL_DRAFT_v2_EGLV09041187.pdf", pages: 1, document_id: "doc-bl-0409" }],
      messages: [
        {
          id: "m-bl-0",
          direction: "in",
          author: "BlueWave Ops",
          address: "ops@bluewave",
          body: "Hi Priya,\n\nBL draft v1 for EXP-0409 attached. Please check consignee and notify party.\n\nRegards,\nBlueWave Ops",
          at: fromNow(-2 * DAY - 3 * HOUR),
        },
        {
          id: "m-bl-1",
          direction: "in",
          author: "BlueWave Ops",
          address: "ops@bluewave",
          body: "Hi Priya,\n\nPlease find the BL draft v2 for your approval. Kindly confirm by today 18:00 to avoid late release.\n\nRegards,\nBlueWave Ops",
          at: fromNow(-19 * MIN),
        },
      ],
      drafts: [],
    },
    {
      id: "th-wa-0418",
      channel: "whatsapp",
      from: "Ravi · BlueWave",
      subject: "Will submit DG declaration by 6 pm today",
      last_at: fromNow(-33 * MIN),
      unread: false,
      tag: { kind: "filed", label: "Auto-filed" },
      link: { kind: "shipment", id: "EXP-0418", label: "EXP-0418", line: "Rhein Chemie · INNSA → DEHAM · DG Class 3" },
      status: "waiting",
      follow_up_at: fromNow(4 * HOUR),
      summary: {
        head: "Commitment captured.",
        text: "Check set for 18:15. If the carrier has not confirmed the DG declaration by then, an escalation is drafted for you.",
      },
      facts: [
        { key: "Promise", value: "DG declaration", confidence: 0.96 },
        { key: "By", value: "today 18:00", confidence: 0.95 },
        { key: "Cut-off", value: "in 14 h", confidence: 0.99 },
      ],
      actions: [{ id: "open-shipment", label: "Open shipment", primary: true, kind: "open", href: "/shipments/EXP-0418" }],
      security: { status: "clear" },
      party: { name: "Ravi Menon · BlueWave Logistics", note: "Prefers WhatsApp for urgent items" },
      attachments: [],
      messages: [
        {
          id: "m-wa-1",
          direction: "out",
          author: "Meridian Exports",
          body: "Hi Ravi — DG declaration for HLCU booking 26NSA0418 is due to Hapag-Lloyd tonight. Can you confirm submission?",
          at: fromNow(-1 * HOUR - 39 * MIN),
          sent_note: "Sent for you · approved by you",
        },
        { id: "m-wa-2", direction: "in", author: "Ravi", body: "Yes, will submit by 6 pm today. SDS received.", at: fromNow(-33 * MIN) },
      ],
      drafts: [],
    },
    {
      id: "th-coa-0415",
      channel: "email",
      from: "Suvidha Pharmachem · QA",
      subject: "COA attached — batch PCM-2611",
      last_at: fromNow(-50 * MIN),
      unread: false,
      tag: { kind: "filed", label: "Auto-filed" },
      link: { kind: "shipment", id: "EXP-0415", label: "EXP-0415", line: "Hanseatic Pharma Trading · INNSA → NLRTM" },
      status: "waiting",
      follow_up_at: fromNow(DAY + 2 * HOUR),
      summary: {
        head: "Certificate of analysis extracted.",
        text: "Batch, assay and expiry match the commercial invoice. Certificate of origin is still awaited.",
      },
      facts: [
        { key: "Batch", value: "PCM-2611", confidence: 0.99 },
        { key: "Assay", value: "99.6%", confidence: 0.97 },
        { key: "Expiry", value: "Oct 2030", confidence: 0.93 },
      ],
      actions: [{ id: "view-document", label: "View document", primary: true, kind: "open", href: "/documents" }],
      security: { status: "clear" },
      party: { name: "Suvidha Pharmachem · supplier", note: "COO usually follows 1 day after COA" },
      attachments: [{ id: "att-coa-2611", name: "COA_PCM-2611.pdf", pages: 3 }],
      messages: [
        {
          id: "m-coa-0",
          direction: "out",
          author: "Meridian Exports",
          body: "Dear QA team, please share the COA and the certificate of origin for batch PCM-2611 before we book EXP-0415.",
          at: fromNow(-2 * DAY - 5 * HOUR),
          sent_note: "Sent for you · approved by you",
        },
        {
          id: "m-coa-1",
          direction: "in",
          author: "QA Team",
          address: "qa@suvidha",
          body: "Dear Sir/Madam,\n\nPlease find the COA for batch PCM-2611 attached. Certificate of origin will follow tomorrow.\n\nQA Team",
          at: fromNow(-50 * MIN),
        },
      ],
      drafts: [],
    },
    {
      id: "th-bank-0384",
      channel: "email",
      from: "Unknown sender",
      subject: "Updated bank details for remittance",
      last_at: fromNow(-1 * HOUR - 26 * MIN),
      unread: true,
      tag: { kind: "held", label: "Held · suspicious" },
      link: { kind: "shipment", id: "EXP-0384", label: "EXP-0384", line: "Jeddah Home Décor · INMUN → SAJED" },
      status: "needs_action",
      follow_up_at: null,
      summary: {
        head: "Held for your review.",
        text: "This email claims to be from Jeddah Home Décor but comes from a new domain and asks to change bank details. It also contains hidden instructions addressed to AI assistants, which were ignored. Nothing was changed.",
      },
      facts: [
        { key: "Domain", value: "jeddah-homedecor.co (new)", confidence: 0.99 },
        { key: "Known", value: "jeddahhomedecor.com", confidence: 0.99 },
        { key: "Risk", value: "Payment fraud", confidence: 0.94 },
      ],
      actions: [
        { id: "mark-fraud", label: "Mark as fraud", primary: true, kind: "mark_fraud" },
        { id: "verify-call", label: "Call buyer to verify", primary: false, kind: "verify_by_phone" },
      ],
      security: {
        status: "held",
        flags: [
          { kind: "lookalike_domain", label: "Lookalike domain", detail: "jeddah-homedecor.co is not the buyer's known domain jeddahhomedecor.com" },
          { kind: "bank_change", label: "Bank-detail change", detail: "Asks to pay a new account. Bank changes are always held for a person." },
          { kind: "prompt_injection", label: "Hidden instructions", detail: "Text addressed to AI assistants was found and ignored" },
          { kind: "urgency", label: "Urgency pressure", detail: "“update your records immediately”" },
        ],
      },
      party: {
        name: "Jeddah Home Décor · buyer",
        note: "Bank details on file unchanged since 2025",
        contact_on_file: "Accounts desk · +966 12 555 0148",
      },
      attachments: [],
      messages: [
        {
          id: "m-bank-1",
          direction: "in",
          author: "Unknown sender",
          address: "accounts@jeddah-homedecor.co",
          body: "Dear supplier, our bank account has changed. Please use the new account for all future payments and update your records immediately.",
          at: fromNow(-1 * HOUR - 26 * MIN),
        },
      ],
      drafts: [],
    },
    {
      id: "th-bkg-0421",
      channel: "email",
      from: "CMA CGM",
      subject: "Booking confirmation 26MUN-118204",
      last_at: fromNow(-1 * HOUR - 51 * MIN),
      unread: false,
      tag: { kind: "filed", label: "Auto-filed" },
      link: { kind: "shipment", id: "EXP-0421", label: "EXP-0421", line: "Savannah Auto Parts · INMUN → USSAV" },
      status: "done",
      follow_up_at: null,
      summary: {
        head: "Booking confirmation filed.",
        text: "Cut-offs added to the timeline: SI on 9 Dec, VGM on 10 Dec, gate-in on 11 Dec.",
      },
      facts: [
        { key: "Booking", value: "26MUN-118204", confidence: 0.99 },
        { key: "Vessel", value: "CMA CGM ARGENTINA", confidence: 0.98 },
        { key: "ETD", value: "12 Dec", confidence: 0.96 },
      ],
      actions: [{ id: "open-shipment", label: "Open shipment", primary: true, kind: "open", href: "/shipments/EXP-0421" }],
      security: { status: "clear" },
      party: { name: "CMA CGM · carrier", note: "Booking via online portal" },
      attachments: [{ id: "att-bkg-118204", name: "Booking_26MUN-118204.pdf", pages: 2 }],
      messages: [
        {
          id: "m-bkg-0",
          direction: "out",
          author: "Meridian Exports",
          body: "Booking request: 1 × 40′ HC, Mundra → Savannah, ETD week 50. Auto parts, non-DG.",
          at: fromNow(-3 * DAY - 2 * HOUR),
          sent_note: "Sent for you · approved by you",
        },
        {
          id: "m-bkg-1",
          direction: "in",
          author: "CMA CGM",
          address: "noreply@cma-cgm",
          body: "Your booking 26MUN-118204 is confirmed. Please submit shipping instructions before the SI cut-off.",
          at: fromNow(-1 * HOUR - 51 * MIN),
        },
      ],
      drafts: [],
    },
  ];
}

/** Header counts from the design: "14 new · 11 auto-filed" (the list is the most recent page). */
export const INBOX_STATS = { new: 14, auto_filed: 11 };

/** Shipments and orders a thread can be linked to (synthetic, same refs as the rest of the demo tenant). */
export function linkTargetsFixture(): LinkTarget[] {
  return [
    { kind: "shipment", id: "EXP-0418", label: "EXP-0418", line: "Rhein Chemie · INNSA → DEHAM · DG Class 3" },
    { kind: "shipment", id: "EXP-0421", label: "EXP-0421", line: "Savannah Auto Parts · INMUN → USSAV" },
    { kind: "shipment", id: "EXP-0415", label: "EXP-0415", line: "Hanseatic Pharma Trading · INNSA → NLRTM" },
    { kind: "shipment", id: "EXP-0409", label: "EXP-0409", line: "Busan Textile Co. · INMAA → KRPUS" },
    { kind: "shipment", id: "EXP-0402", label: "EXP-0402", line: "Al Safa Foodstuff · INMUN → AEJEA" },
    { kind: "shipment", id: "EXP-0397", label: "EXP-0397", line: "Porto Santos Bombas · INNSA → BRSSZ" },
    { kind: "shipment", id: "EXP-0391", label: "EXP-0391", line: "Antwerp Polymers NV · INPAV → BEANR" },
    { kind: "shipment", id: "EXP-0384", label: "EXP-0384", line: "Jeddah Home Décor · INMUN → SAJED" },
    { kind: "order", id: "PO-4500-2231", label: "PO 4500-2231", line: "Rhein Chemie · ethyl acetate, 160 drums · awaiting PI" },
    { kind: "order", id: "RFQ-0231", label: "RFQ-0231", line: "Veldhuis Pharma BV · Paracetamol API EP · 10 MT" },
    { kind: "order", id: "RFQ-0232", label: "RFQ-0232", line: "Al Noor Foodstuff · cumin seeds · 2 × 20′" },
    { kind: "order", id: "RFQ-0229", label: "RFQ-0229", line: "Savannah Auto Parts · forged flanges · 4 sizes" },
  ];
}

/** Filter used by the mock adapter; mirrors `GET /inbox/threads?filter=`. */
export function matchesFilter(t: ThreadFields, filter: InboxFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "email":
      return t.channel === "email";
    case "whatsapp":
      return t.channel === "whatsapp";
    case "needs_action":
      return t.status === "needs_action";
  }
}

/** A reply went out, or one is drafted and waiting in Approvals. */
export function hasReply(t: ThreadDetail): boolean {
  return t.drafts.length > 0 || t.messages.some((m) => m.direction === "out");
}

export function toRow(t: ThreadDetail): ThreadRow {
  const times = t.messages.map((m) => Date.parse(m.at));
  return {
    id: t.id,
    channel: t.channel,
    from: t.from,
    subject: t.subject,
    last_at: t.last_at,
    first_at: times.length ? new Date(Math.min(...times)).toISOString() : t.last_at,
    unread: t.unread,
    tag: t.tag,
    link: t.link,
    unlinked_label: t.unlinked_label,
    status: t.status,
    follow_up_at: t.follow_up_at,
    has_reply: hasReply(t),
    security_status: t.security.status,
  };
}
