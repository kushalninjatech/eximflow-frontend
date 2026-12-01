// Synthetic demo data only (CLAUDE.md rule 5). Times are relative to now.
// Answers reuse the numbers other screens show (operations summary, payments, approvals) so nothing contradicts.
import { DAY, HOUR, MIN, fromNow } from "@/lib/api/core/mock";
import { formatMoney } from "@/lib/format";
import type { AnswerBlock, Citation, Conversation } from "./types";

export interface SeededAnswer {
  key: string;
  /** Matched against the question. */
  match: RegExp;
  steps: string[];
  blocks: (now: string) => AnswerBlock[];
}

const usd = (amount: string) => formatMoney({ amount, currency: "USD" }, { decimals: 0 });
const inr = (amount: string) => formatMoney({ amount, currency: "INR" }, { decimals: 0 });

const DEFAULT_STEPS = ["Reading shipments and cut-offs…", "Checking documents and approvals…", "Drafting answer…"];

export const SEEDED_ANSWERS: SeededAnswer[] = [
  {
    key: "vessel",
    match: /miss(ing)? (the|their|a)? ?vessel/i,
    steps: DEFAULT_STEPS,
    blocks: (now) => [
      { type: "text", text: "Two shipments are at risk of missing their vessel. The rest have every cut-off covered." },
      {
        type: "risks",
        items: [
          { ref: "EXP-0418", who: "Rhein Chemie · Hapag-Lloyd", why: "DG declaration not yet confirmed by the forwarder", due_at: fromNow(14 * HOUR + 10 * MIN + 22_000), what: "DG cut-off", href: "/shipments/EXP-0418" },
          { ref: "EXP-0409", who: "Busan Textile · Evergreen", why: "BL draft has 2 blocking mismatches; v3 not received", due_at: fromNow(44 * HOUR), what: "Gate-in cut-off", href: "/shipments/EXP-0409" },
        ],
      },
      { type: "note", text: "Checked 38 active shipments · cut-offs from carrier bookings", at: now },
      {
        type: "sources",
        items: [
          { kind: "shipment", label: "EXP-0418 · Hapag-Lloyd booking", href: "/shipments/EXP-0418" },
          { kind: "document", label: "EXP-0409 · BL draft v2", href: "/documents/doc-bl-0409" },
          { kind: "shipment", label: "All active shipments", href: "/shipments" },
        ],
      },
    ],
  },
  {
    key: "chase",
    match: /chase|tell the buyer|ETD is on track/i,
    steps: ["Reading EXP-0418 and its messages…", "Drafting the WhatsApp and the email…", "Setting a follow-up check…"],
    blocks: () => [
      { type: "text", text: "Done as drafts. Both messages leave the platform, so they need your approval." },
      {
        type: "actions",
        id: "act-chase-0418",
        items: [
          { title: "WhatsApp to Ravi (BlueWave)", detail: "Asks for DG declaration submission before 18:00; attaches SDS", status: "needs_approval", approval_id: "apr-purser-wa-0418" },
          { title: "Email to Rhein Chemie", detail: "ETD 03 Dec on Northern Star 0471W confirmed; documents follow after loading", status: "needs_approval", approval_id: "apr-purser-email-0418" },
          { title: "Follow-up check at 18:15", detail: "Escalates to you if the carrier has not confirmed the DG declaration", status: "scheduled" },
        ],
        approve_label: "Approve both & send",
        sent_note: "Sent to BlueWave Logistics and Rhein Chemie · follow-up set for 18:15",
      },
    ],
  },
  {
    key: "overdue",
    match: /overdue|late payments?|payments? (are )?(late|due)/i,
    steps: ["Reading invoices and receivables…", "Checking bank advices and FIRAs…", "Drafting answer…"],
    blocks: () => [
      { type: "text", text: `3 invoices are overdue, ${usd("186300")} in total. The oldest is Casa Nova Revestimentos at 44 days.` },
      {
        type: "table",
        columns: ["Invoice", "Buyer", "Amount", "Terms", "Late"],
        numeric: [false, false, true, false, true],
        rows: [
          { cells: ["INV/26-27/0355", "Casa Nova Revestimentos", usd("68300"), "DA 45", "44 days"], href: "/payments" },
          { cells: ["INV/26-27/0371", "Rhein Chemie Handels GmbH", usd("84600"), "DA 60", "26 days"], href: "/payments" },
          { cells: ["INV/26-27/0391", "Red Sea Trading Est.", usd("33400"), "CAD", "9 days"], href: "/payments" },
        ],
      },
      { type: "text", text: "Reminders for all three are ready in Payments. Each one goes out only after you approve it." },
      { type: "sources", items: [{ kind: "payment", label: "Payments · overdue invoices", href: "/payments" }] },
    ],
  },
  {
    key: "manager",
    match: /summari[sz]e|for my manager|today in short/i,
    steps: ["Reading today's activity…", "Checking approvals, cut-offs and payments…", "Writing the summary…"],
    blocks: () => [
      {
        type: "text",
        text:
          "Here is today in short, ready to paste:\n\n" +
          "• 46 tasks done overnight; 5 decisions are waiting for approval.\n" +
          "• Next hard cut-off: DG declaration for EXP-0418 (Hapag-Lloyd) tonight. The forwarder has promised it by 18:00.\n" +
          "• EXP-0409: BL draft v2 has 2 blocking mismatches; the correction request is waiting in Approvals.\n" +
          "• Documents: 84% ready across active shipments, 4 blocking issues.\n" +
          `• Money: ${usd("212000")} received this week; 3 invoices overdue (${usd("186300")}).`,
      },
      {
        type: "sources",
        items: [
          { kind: "approval", label: "Approvals · 5 waiting", href: "/approvals" },
          { kind: "shipment", label: "EXP-0418", href: "/shipments/EXP-0418" },
          { kind: "document", label: "EXP-0409 · BL draft v2", href: "/documents/doc-bl-0409" },
          { kind: "payment", label: "Payments", href: "/payments" },
        ],
      },
    ],
  },
  {
    key: "pricelist",
    match: /price ?list/i,
    steps: ["Reading December prices and supplier quotes…", "Applying cost changes…", "Drafting the price list…"],
    blocks: () => [
      { type: "text", text: "I drafted the January price list from December's list and the supplier quotes received since. It is a draft document, so it waits in Approvals before any buyer sees it." },
      {
        type: "table",
        columns: ["Product", "Unit", "December", "January"],
        numeric: [false, false, true, true],
        rows: [
          { cells: ["Ethyl acetate · DG 3", "per drum", formatMoney({ amount: "182", currency: "USD" }), formatMoney({ amount: "188", currency: "USD" })] },
          { cells: ["Paracetamol API · EP", "per kg", formatMoney({ amount: "9.60", currency: "USD" }), formatMoney({ amount: "9.80", currency: "USD" })] },
          { cells: ["Cumin seeds · Singapore quality", "per MT", usd("3450"), usd("3380")] },
          { cells: ["Forged flanges · A105 (avg)", "per pc", formatMoney({ amount: "6.40", currency: "USD" }), formatMoney({ amount: "6.40", currency: "USD" })] },
          { cells: ["Combed cotton yarn 30s", "per kg", formatMoney({ amount: "3.05", currency: "USD" }), formatMoney({ amount: "3.10", currency: "USD" })] },
        ],
      },
      {
        type: "actions",
        id: "act-pricelist-jan",
        items: [{ title: "January price list · draft", detail: "5 products · USD · FOB Indian port · valid 1–31 January", status: "needs_approval", approval_id: "apr-purser-pricelist-jan" }],
      },
      { type: "sources", items: [{ kind: "order", label: "Orders · recent quotations", href: "/orders" }] },
    ],
  },
  {
    key: "incentives",
    match: /incentive|rodtep|drawback|igst refund/i,
    steps: ["Reading shipping bills…", "Checking RoDTEP, drawback and IGST refund status…", "Drafting answer…"],
    blocks: () => [
      { type: "text", text: `${inr("420000")} in export incentives is still due for Q3 (October–December). Four items need a person:` },
      {
        type: "table",
        columns: ["Scheme", "Due", "Status"],
        numeric: [false, true, false],
        rows: [
          { cells: ["RoDTEP", inr("210000"), "7 credited · 2 pending: two shipping bills missed the RoDTEP declaration"], href: "/payments" },
          { cells: ["Duty drawback", inr("140000"), "9 paid · 1 in queue · 1 query on SB 8841207 (old AD code)"], href: "/payments" },
          { cells: ["IGST refund", inr("70000"), "2 refunded · 1 stuck: invoice differs from the shipping bill by ₹1,240"], href: "/payments" },
        ],
      },
      {
        type: "actions",
        id: "act-incentives-q3",
        items: [
          { title: "RoDTEP amendment requests to your CHA", detail: "2 shipping bills · declaration added", status: "needs_approval", approval_id: "apr-purser-rodtep-amend" },
          { title: "Drawback bank account fix", detail: "SB 8841207 · AD code updated to the current account", status: "needs_approval", approval_id: "apr-purser-drawback-ad" },
        ],
      },
      { type: "sources", items: [{ kind: "payment", label: "Payments · incentives", href: "/payments" }] },
    ],
  },
  {
    key: "quotes",
    match: /forwarder quotes|freight quotes|compare.*quotes?/i,
    steps: ["Reading freight quotes for EXP-0421…", "Comparing landed cost and transit…", "Drafting answer…"],
    blocks: () => [
      { type: "text", text: "3 of 4 requested quotes are in for EXP-0421 (2 × 40′ HC, Mundra → Savannah). Line B has the lowest landed cost; Line A is 3 days faster but $380 per box more. The buyer's deadline allows either." },
      {
        type: "table",
        columns: ["Option", "Rate", "Transit", "Free days"],
        numeric: [false, true, true, true],
        rows: [
          { cells: ["Line B · via forwarder (recommended)", `${usd("3140")} / 40′`, "29 days", "14"] },
          { cells: ["Line A · direct", `${usd("3520")} / 40′`, "26 days", "10"] },
          { cells: ["Line C · direct", `${usd("3410")} / 40′`, "31 days", "7"] },
        ],
      },
      {
        type: "actions",
        id: "act-freight-0421",
        items: [{ title: "Book Line B for EXP-0421", detail: "Decision waiting in Approvals · the booking request goes out after you approve", status: "needs_approval", approval_id: "apr-purser-freight-0421" }],
      },
      { type: "sources", items: [{ kind: "shipment", label: "EXP-0421", href: "/shipments/EXP-0421" }, { kind: "approval", label: "Choose freight for Savannah", href: "/approvals" }] },
    ],
  },
  {
    key: "exp0377",
    match: /0377/,
    steps: ["Reading EXP-0377 timeline…", "Checking carrier and tracking events…", "Drafting answer…"],
    blocks: () => [
      { type: "text", text: "EXP-0377 (Busan Textile Co., cotton yarn to Busan) sailed 5 days later than planned. The vessel omitted Chennai because of berth congestion, so the containers rolled to the next sailing. Documents were complete on time; the delay was on the carrier's side." },
      { type: "text", text: `The buyer was told the same day. Invoice INV/26-27/0377 (${usd("71800")}, DA 30) is due on 9 Dec.` },
      {
        type: "sources",
        items: [
          { kind: "shipment", label: "EXP-0377 · timeline", href: "/shipments?q=EXP-0377" },
          { kind: "payment", label: "INV/26-27/0377", href: "/payments" },
        ],
      },
    ],
  },
];

/** Suggested prompts under the composer (design chips). */
export const SUGGESTED_PROMPTS = ["Which payments are overdue?", "Summarise today for my manager", "Draft January price list"];

/** Prompts offered on an empty conversation. */
export const STARTER_PROMPTS = ["What could miss the vessel this week?", "Which payments are overdue?", "Compare forwarder quotes", "Incentives pending for Q3"];

export function findSeed(question: string): SeededAnswer | undefined {
  return SEEDED_ANSWERS.find((s) => s.match.test(question));
}

/** Answer for any other question: says where Purser would look, never invents figures. */
export function genericAnswer(question: string): { steps: string[]; blocks: AnswerBlock[] } {
  const q = question.toLowerCase();
  const places: string[] = [];
  const sources: Citation[] = [];
  const refs = [...new Set(question.match(/EXP-\d{4}/gi)?.map((r) => r.toUpperCase()) ?? [])];
  for (const ref of refs.slice(0, 3)) {
    places.push(`the ${ref} timeline with its documents and messages`);
    sources.push({ kind: "shipment", label: ref, href: `/shipments/${ref}` });
  }
  const topics: [RegExp, string, Citation][] = [
    [/payment|invoice|paid|fira|brc|receivable|collect/, "invoices, bank advices and FIRAs", { kind: "payment", label: "Payments", href: "/payments" }],
    [/document|\bbl\b|coa|certificate|packing|draft/, "documents with their check findings", { kind: "document", label: "Documents", href: "/documents" }],
    [/order|rfq|quot|\bpo\b|\bpi\b/, "orders, quotations and POs", { kind: "order", label: "Orders", href: "/orders" }],
    [/buyer|supplier|customer|party|forwarder|carrier|cha\b/, "party records with their history", { kind: "party", label: "Parties", href: "/parties" }],
    [/approv|pending|waiting/, "the approvals queue", { kind: "approval", label: "Approvals", href: "/approvals" }],
    [/ship|vessel|container|cut-?off|eta|etd|booking/, "active shipments, bookings and cut-offs", { kind: "shipment", label: "Shipments", href: "/shipments" }],
  ];
  for (const [re, place, cite] of topics) {
    if (re.test(q)) {
      places.push(place);
      sources.push(cite);
    }
  }
  if (places.length === 0) {
    places.push("shipments, documents, messages and payments you can see");
    sources.push({ kind: "shipment", label: "Shipments", href: "/shipments" });
  }
  const list = places.length === 1 ? places[0] : `${places.slice(0, -1).join(", ")} and ${places.at(-1)}`;
  return {
    steps: ["Searching shipments, documents and messages…", "Drafting answer…"],
    blocks: [
      { type: "text", text: `I don't have a confident answer to that yet. To answer it I would look up ${list}.` },
      { type: "text", text: "Ask me about a shipment reference, a buyer or a document for a precise answer with sources. Nothing was changed." },
      { type: "sources", items: sources },
    ],
  };
}

function q(id: string, text: string, at: string) {
  return { id, role: "user" as const, text, created_at: at };
}
function a(id: string, blocks: AnswerBlock[], at: string) {
  return { id, role: "assistant" as const, blocks, status: "done" as const, created_at: at };
}
function seed(key: string, at: string): AnswerBlock[] {
  return SEEDED_ANSWERS.find((s) => s.key === key)!.blocks(at);
}

/** Conversation history from the design: today and this week. */
export function conversationsFixture(): Conversation[] {
  const t1 = fromNow(-12 * MIN);
  const t2 = fromNow(-9 * MIN);
  const tp = fromNow(-2 * HOUR - 5 * MIN);
  const ti = fromNow(-2 * DAY - 3 * HOUR);
  const tq = fromNow(-3 * DAY - 1 * HOUR);
  const tx = fromNow(-4 * DAY - 5 * HOUR);
  return [
    {
      id: "conv-vessel",
      title: "What could miss the vessel?",
      updated_at: t2,
      messages: [
        q("msg-v1", "What could miss the vessel this week?", t1),
        a("msg-v2", seed("vessel", t1), t1),
        q("msg-v3", "Chase the forwarder on the DG declaration for 0418 and tell the buyer the ETD is on track.", t2),
        a("msg-v4", seed("chase", t2), t2),
      ],
    },
    { id: "conv-pricelist", title: "Draft January price list", updated_at: tp, messages: [q("msg-p1", "Draft January price list", tp), a("msg-p2", seed("pricelist", tp), tp)] },
    { id: "conv-incentives", title: "Incentives pending for Q3", updated_at: ti, messages: [q("msg-i1", "Incentives pending for Q3", ti), a("msg-i2", seed("incentives", ti), ti)] },
    { id: "conv-quotes", title: "Compare forwarder quotes", updated_at: tq, messages: [q("msg-q1", "Compare forwarder quotes", tq), a("msg-q2", seed("quotes", tq), tq)] },
    { id: "conv-0377", title: "Why was EXP-0377 delayed?", updated_at: tx, messages: [q("msg-x1", "Why was EXP-0377 delayed?", tx), a("msg-x2", seed("exp0377", tx), tx)] },
  ];
}
