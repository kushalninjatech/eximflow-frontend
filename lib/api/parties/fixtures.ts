// Synthetic demo data only (CLAUDE.md rule 5). Identifier labels come from each party's country pack.
import type { Money } from "@/lib/api/core/types";
import { DAY, HOUR, fromNow } from "@/lib/api/core/mock";
import type { DocumentRule, MemoryItem, PartyChannel, PartyContact, PartyDetail, PartyIdentifier, PartyStat, PartyType } from "./types";

const usd = (amount: string): Money => ({ amount, currency: "USD" });
const inr = (amount: string): Money => ({ amount, currency: "INR" });
const stat = (label: string, value: string | Money): PartyStat => (typeof value === "string" ? { label, value } : { label, money: value });
const ident = (label: string, value: string): PartyIdentifier => ({ label, value });

type RawContact = [name: string, role: string, address: string, channel: PartyChannel];
type RawRule = [text: string, source: string, memoryIndex?: number];
type RawMemory = [text: string, learnedBy: string, evidence: string, confirmed: boolean, confidence: number];

interface RawParty {
  id: string;
  name: string;
  type: PartyType;
  city: string;
  country: string;
  identifiers: PartyIdentifier[];
  open: number | null;
  channel: PartyChannel;
  languages: string[];
  hours: string;
  stats: PartyStat[];
  contacts: RawContact[];
  rules: RawRule[];
  memory: RawMemory[];
}

const RAW: RawParty[] = [
  {
    id: "rhein-chemie", name: "Rhein Chemie Handels GmbH", type: "customer", city: "Hamburg", country: "DE",
    identifiers: [ident("VAT", "DE811204556"), ident("EORI", "DE4471120098")], open: 3, channel: "email", languages: ["English"], hours: "08:00–17:00 CET",
    stats: [stat("Shipped, 12 mo", usd("1260000.00")), stat("Avg days to pay", "49"), stat("On-time docs", "96%"), stat("Credit used", "62%")],
    contacts: [["Jonas Albrecht", "Purchasing", "j.albrecht@", "email"], ["Katrin Weiss", "Logistics", "+49 40 …", "whatsapp"]],
    rules: [["One combined PDF for every document pack", "Set by buyer · 12 Nov"], ["BL notify party: Elbe Customs Services GmbH", "Learned", 1], ["Invoice shows UN number and packing group per line", "Rule pack · DG chemicals → EU"]],
    memory: [
      ["Wants all documents as one combined PDF", "Smart inbox", "buyer email, 12 Nov", true, 0.97],
      ["Notify party on BL is their customs broker, Elbe Customs Services", "Cross-check", "your 3 corrections on EXP-0352, 0371, 0384", false, 0.91],
      ["Usually pays 4 days after the due date", "Receivables", "11 matched FIRAs since March", false, 0.88],
      ["Katrin answers faster on WhatsApp than email", "Follow-up", "reply times on 14 threads", true, 0.93],
    ],
  },
  {
    id: "veldhuis-pharma", name: "Veldhuis Pharma BV", type: "customer", city: "Rotterdam", country: "NL",
    identifiers: [ident("VAT", "NL859012334B01")], open: 1, channel: "email", languages: ["English"], hours: "09:00–17:30 CET",
    stats: [stat("Shipped, 12 mo", usd("384000.00")), stat("Avg days to pay", "58"), stat("On-time docs", "91%"), stat("Credit used", "41%")],
    contacts: [["Marloes de Vries", "Purchasing", "m.devries@", "email"], ["Pieter Smit", "QA", "p.smit@", "email"]],
    rules: [["CoA per batch, signed by QA head", "Set by buyer"], ["Written Confirmation (CDSCO) with every shipment", "Rule pack · Pharma API → EU"]],
    memory: [
      ["QA must approve the CoA before you ship", "Smart inbox", "email thread, 3 Oct", true, 0.95],
      ["Asks for retest period on every quote", "Smart inbox", "4 of 4 RFQs", false, 0.9],
    ],
  },
  {
    id: "busan-textile", name: "Busan Textile Co.", type: "customer", city: "Busan", country: "KR",
    identifiers: [ident("BRN", "602-81-44120")], open: 2, channel: "email", languages: ["English", "Korean"], hours: "09:00–18:00 KST",
    stats: [stat("Shipped, 12 mo", usd("612000.00")), stat("Avg days to pay", "31"), stat("On-time docs", "98%"), stat("Credit used", "35%")],
    contacts: [["Min-jun Park", "Import manager", "mj.park@", "email"]],
    rules: [["Certificate of origin under India–Korea CEPA", "Rule pack · Textiles → Korea"], ["Notify party: their customs broker", "Learned", 0]],
    memory: [["Customs broker goes as notify party on every BL", "Cross-check", "3 corrections on EXP-0377, 0391, 0409", true, 0.96]],
  },
  {
    id: "al-noor-foodstuff", name: "Al Noor Foodstuff LLC", type: "customer", city: "Dubai", country: "AE",
    identifiers: [ident("TRN", "100244781900003")], open: 1, channel: "whatsapp", languages: ["English", "Arabic"], hours: "Sun–Thu",
    stats: [stat("Shipped, 12 mo", usd("298000.00")), stat("Avg days to pay", "LC at sight"), stat("On-time docs", "94%"), stat("Credit used", "—")],
    contacts: [["Yousef Haddad", "Owner", "+971 50 …", "whatsapp"]],
    rules: [["Health certificate legalised by the embassy", "Rule pack · Spices → GCC"]],
    memory: [["Sends requirements as WhatsApp voice notes", "Smart inbox", "6 voice notes transcribed", false, 0.89]],
  },
  {
    id: "savannah-auto-parts", name: "Savannah Auto Parts Inc.", type: "customer", city: "Savannah", country: "US",
    identifiers: [ident("EIN", "58-2201947")], open: 1, channel: "email", languages: ["English"], hours: "08:00–17:00 EST",
    stats: [stat("Shipped, 12 mo", usd("215000.00")), stat("Avg days to pay", "44"), stat("On-time docs", "100%"), stat("Credit used", "28%")],
    contacts: [["Dana Whitfield", "Sourcing", "d.whitfield@", "email"]],
    rules: [["ISF data to their broker 72 h before loading", "Rule pack · Engineering → USA"]],
    memory: [["Sends drawings as PDF with revision letter in the file name", "Document reading", "5 drawings read", true, 0.94]],
  },
  {
    id: "nordtex", name: "Nordtex GmbH", type: "customer", city: "Hamburg", country: "DE",
    identifiers: [ident("VAT", "DE298114630")], open: 1, channel: "email", languages: ["English", "German"], hours: "08:00–16:30 CET",
    stats: [stat("Shipped, 12 mo", usd("341000.00")), stat("Avg days to pay", "38"), stat("On-time docs", "95%"), stat("Credit used", "47%")],
    contacts: [["Lena Brandt", "Yarn buyer", "l.brandt@", "email"]],
    rules: [["Bale labels in German and English", "Set by buyer"]],
    memory: [["Replies to quotations only after their Thursday buying meeting", "Follow-up", "reply times on 9 quotations", false, 0.86]],
  },
  {
    id: "casa-nova", name: "Casa Nova Revestimentos", type: "customer", city: "Santos", country: "BR",
    identifiers: [ident("CNPJ", "12.345.678/0001-90")], open: 1, channel: "email", languages: ["Portuguese", "English"], hours: "08:00–17:00 BRT",
    stats: [stat("Shipped, 12 mo", usd("188000.00")), stat("Avg days to pay", "52"), stat("On-time docs", "93%"), stat("Credit used", "39%")],
    contacts: [["Rafael Costa", "Compras", "r.costa@", "email"]],
    rules: [["Commercial invoice in Portuguese with NCM codes", "Rule pack · Building materials → Brazil"]],
    memory: [],
  },
  {
    id: "red-sea-trading", name: "Red Sea Trading Est.", type: "customer", city: "Jeddah", country: "SA",
    identifiers: [ident("VAT", "300118844200003")], open: 1, channel: "whatsapp", languages: ["Arabic", "English"], hours: "Sun–Thu",
    stats: [stat("Shipped, 12 mo", usd("142000.00")), stat("Avg days to pay", "34"), stat("On-time docs", "90%"), stat("Credit used", "22%")],
    contacts: [["Omar Basri", "Owner", "+966 55 …", "whatsapp"]],
    rules: [["SABER certificate before booking", "Rule pack · Spices → GCC"]],
    memory: [["Always asks for a sortex report with turmeric", "Cross-check", "3 of the last 4 turmeric orders", false, 0.87]],
  },
  {
    id: "scheldt-chemicals", name: "Scheldt Chemicals NV", type: "customer", city: "Antwerp", country: "BE",
    identifiers: [ident("VAT", "BE0478123456")], open: 1, channel: "email", languages: ["English", "Dutch"], hours: "08:30–17:00 CET",
    stats: [stat("Shipped, 12 mo", usd("455000.00")), stat("Avg days to pay", "30"), stat("On-time docs", "97%"), stat("Credit used", "51%")],
    contacts: [["Sofie Peeters", "Supply chain", "s.peeters@", "email"]],
    rules: [["ISO tank cleaning certificate with every tank", "Set by buyer"]],
    memory: [],
  },
  {
    id: "gujarat-solvents", name: "Gujarat Solvents Pvt Ltd", type: "supplier", city: "Ankleshwar", country: "IN",
    identifiers: [ident("GSTIN", "24AACCG4421K1Z8"), ident("PAN", "AACCG4421K")], open: 2, channel: "whatsapp", languages: ["English", "Gujarati"], hours: "09:30–19:00 IST",
    stats: [stat("Bought, 12 mo", inr("38000000.00")), stat("Avg lead time", "9 d"), stat("On-time", "88%"), stat("Open POs", "2")],
    contacts: [["Hitesh Patel", "Dispatch", "+91 98 …", "whatsapp"]],
    rules: [["MSDS and DG packing certificate with every lot", "Rule pack · DG chemicals → EU"]],
    memory: [["Replies within an hour on WhatsApp, slow on email", "Follow-up", "23 threads", false, 0.92]],
  },
  {
    id: "rajkot-forge", name: "Rajkot Forge Works", type: "supplier", city: "Rajkot", country: "IN",
    identifiers: [ident("GSTIN", "24AAFFR8810Q1ZC")], open: 1, channel: "phone", languages: ["Gujarati", "Hindi"], hours: "10:00–19:00 IST",
    stats: [stat("Bought, 12 mo", inr("11000000.00")), stat("Avg lead time", "21 d"), stat("On-time", "82%"), stat("Open POs", "1")],
    contacts: [["Mahesh Vaghela", "Owner", "+91 97 …", "phone"]],
    rules: [["Mill test certificate EN 10204 3.1", "Set by you"]],
    memory: [["Confirms dispatch only after a phone call", "Follow-up", "your notes on 4 shipments", false, 0.84]],
  },
  {
    id: "bluewave-logistics", name: "BlueWave Logistics", type: "forwarder", city: "Mumbai", country: "IN",
    identifiers: [ident("IEC", "0312045567")], open: 4, channel: "whatsapp", languages: ["English"], hours: "24 × 7",
    stats: [stat("Jobs, 12 mo", "46"), stat("Avg quote reply", "3 h"), stat("Cut-offs missed", "1"), stat("Open jobs", "4")],
    contacts: [["Ravi Menon", "Ops lead", "+91 99 …", "whatsapp"], ["Sunita Rao", "Pricing", "pricing@", "email"]],
    rules: [["Send DG declaration draft 48 h before cut-off", "Set by you"]],
    memory: [["Send DG reminders to Ravi on WhatsApp, not email", "Follow-up", "you moved 4 drafts to WhatsApp", true, 0.95]],
  },
  {
    id: "shah-customs", name: "Shah & Co. Customs Brokers", type: "cha", city: "Mundra", country: "IN",
    identifiers: [ident("CHA licence", "R-11/2014")], open: 3, channel: "whatsapp", languages: ["English", "Gujarati"], hours: "09:00–21:00 IST",
    stats: [stat("Jobs, 12 mo", "61"), stat("Avg LEO time", "7 h"), stat("Queries raised", "5"), stat("Open jobs", "3")],
    contacts: [["Kunal Shah", "Partner", "+91 98 …", "whatsapp"]],
    rules: [["Checklist approval before every filing", "Set by you"]],
    memory: [["Needs the final packing list before 2 pm to file same day", "Smart inbox", "3 email threads", false, 0.9]],
  },
  {
    id: "coastal-bank", name: "Coastal Bank · Trade Services", type: "bank", city: "Mumbai", country: "IN",
    identifiers: [ident("AD code", "0510018")], open: null, channel: "portal", languages: ["English"], hours: "10:00–16:00 IST",
    stats: [stat("FIRAs, 12 mo", "74"), stat("Avg e-BRC days", "4"), stat("Pending", "2"), stat("Forward cover", usd("420000.00"))],
    contacts: [["Trade desk", "Relationship manager", "trade.desk@", "email"]],
    rules: [["LC documents presented within 21 days of BL", "UCP 600"]],
    memory: [["Posts FIRAs on the portal around 11:00 each weekday", "Receivables", "42 FIRAs fetched", true, 0.97]],
  },
  {
    id: "hapag-lloyd", name: "Hapag-Lloyd", type: "carrier", city: "Hamburg", country: "DE",
    identifiers: [ident("SCAC", "HLCU")], open: 5, channel: "portal", languages: ["English"], hours: "24 × 7",
    stats: [stat("Bookings, 12 mo", "28"), stat("Rolled boxes", "1"), stat("Track events", "DCSA"), stat("Open", "5")],
    contacts: [["Booking desk", "Mumbai office", "portal", "portal"]],
    rules: [["DG declaration 72 h before vessel cut-off", "Carrier rule"]],
    memory: [["Posts ETA changes about 6 h after the vessel misses a window", "Tracking", "9 ETA changes", false, 0.85]],
  },
  {
    id: "maersk", name: "Maersk", type: "carrier", city: "Copenhagen", country: "DK",
    identifiers: [ident("SCAC", "MAEU")], open: 2, channel: "portal", languages: ["English"], hours: "24 × 7",
    stats: [stat("Bookings, 12 mo", "17"), stat("Rolled boxes", "2"), stat("Track events", "DCSA"), stat("Open", "2")],
    contacts: [["Booking desk", "Mumbai office", "portal", "portal"]],
    rules: [["VGM due 24 h before cut-off", "Carrier rule"]],
    memory: [["Booking confirmations arrive by email, not on the portal", "Smart inbox", "17 bookings", true, 0.96]],
  },
];

export const RULE_SOURCE_PENDING = "Learned · confirm below";
export const RULE_SOURCE_CONFIRMED = "Learned · confirmed";

export function partiesFixture(): { parties: PartyDetail[]; memory: MemoryItem[] } {
  const memory: MemoryItem[] = [];
  const parties = RAW.map((p, i): PartyDetail => {
    const mem = p.memory.map((m, j): MemoryItem => ({
      id: `mem-${p.id}-${j + 1}`,
      party_id: p.id,
      text: m[0],
      learned_by: m[1],
      evidence: m[2],
      confidence: m[4],
      status: m[3] ? "confirmed" : "proposed",
      decided_at: m[3] ? fromNow(-(j + 3) * DAY) : null,
      // Proposed facts are due for a decision within the week, staggered so the calendar stays readable.
      review_by: m[3] ? null : fromNow(((i % 5) + j + 1) * DAY),
    }));
    memory.push(...mem);
    const contacts = p.contacts.map((c, j): PartyContact => ({ id: `ct-${p.id}-${j + 1}`, name: c[0], role: c[1], address: c[2], channel: c[3] }));
    const rules = p.rules.map((r, j): DocumentRule => {
      const linked = r[2] !== undefined ? mem[r[2]] : undefined;
      return {
        id: `rule-${p.id}-${j + 1}`,
        text: r[0],
        source: linked ? (linked.status === "confirmed" ? RULE_SOURCE_CONFIRMED : RULE_SOURCE_PENDING) : r[1],
        memory_id: linked?.id,
      };
    });
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      city: p.city,
      country: p.country,
      identifiers: p.identifiers,
      open_count: p.open,
      preferred_channel: p.channel,
      reachable_channels: [...new Set([p.channel, ...contacts.map((c) => c.channel)])],
      languages: p.languages,
      hours: p.hours,
      headline: p.stats[0],
      primary_contact: contacts[0]?.name ?? null,
      memory_pending: mem.filter((m) => m.status === "proposed").length,
      stats: p.stats,
      contacts,
      document_rules: rules,
    };
  });
  return { parties, memory };
}

/* ---------------- schedule: open shipments, follow-ups and payments per party ---------------- */

/** Shipments by reference; ETD and transit match `lib/api/shipments/fixtures.ts`. Days from now. */
export const SHIPMENTS: Record<string, { cargo: string; etd: number; transit: number }> = {
  "EXP-0418": { cargo: "Ethyl acetate, 80 drums", etd: 2, transit: 26 },
  "EXP-0393": { cargo: "Butyl acetate, 60 drums", etd: -10, transit: 28 },
  "EXP-0409": { cargo: "Combed cotton yarn 30s", etd: 3, transit: 14 },
  "EXP-0429": { cargo: "Polyester yarn 150D", etd: 16, transit: 14 },
  "EXP-0412": { cargo: "Cumin seeds, machine-cleaned", etd: 2, transit: 6 },
  "EXP-0421": { cargo: "Forged crankshafts", etd: 12, transit: 28 },
  "EXP-0426": { cargo: "Steel flanges ASTM A105", etd: 20, transit: 28 },
  "EXP-0425": { cargo: "Cotton yarn Ne 40/1 compact", etd: 22, transit: 26 },
  "EXP-0398": { cargo: "Isopropyl alcohol, 80 drums", etd: -26, transit: 23 },
  "EXP-0416": { cargo: "Mechanical seals", etd: 4, transit: 34 },
  "EXP-0391": { cargo: "PVC resin, 4 × 40′", etd: -21, transit: 22 },
  "EXP-0423": { cargo: "PVC resin, 2 × 40′", etd: 10, transit: 22 },
  "EXP-0402": { cargo: "Whole cumin, 18 MT", etd: -6.5, transit: 10.5 },
};

/** Which shipments each party is on (as buyer, supplier, forwarder, CHA or carrier). */
export const PARTY_SHIPMENTS: Record<string, string[]> = {
  "rhein-chemie": ["EXP-0418", "EXP-0393"],
  "busan-textile": ["EXP-0409", "EXP-0429"],
  "al-noor-foodstuff": ["EXP-0412"],
  "savannah-auto-parts": ["EXP-0421", "EXP-0426"],
  nordtex: ["EXP-0425"],
  "scheldt-chemicals": ["EXP-0398"],
  "gujarat-solvents": ["EXP-0418", "EXP-0393"],
  "rajkot-forge": ["EXP-0426"],
  "bluewave-logistics": ["EXP-0418", "EXP-0421", "EXP-0409", "EXP-0425"],
  "shah-customs": ["EXP-0412", "EXP-0409", "EXP-0416"],
  "hapag-lloyd": ["EXP-0418", "EXP-0393", "EXP-0391", "EXP-0423", "EXP-0416"],
  maersk: ["EXP-0421", "EXP-0402"],
};

/** Follow-ups on shipments (the order follow-ups come from Orders). Hours from now. */
export const SHIPMENT_FOLLOW_UPS: { party_id: string; ref: string; title: string; in: number }[] = [
  { party_id: "bluewave-logistics", ref: "EXP-0418", title: "Confirm DG declaration", in: 14 * HOUR },
  { party_id: "shah-customs", ref: "EXP-0412", title: "LEO status", in: 6 * HOUR },
  { party_id: "maersk", ref: "EXP-0421", title: "Booking confirmation", in: 28 * HOUR },
  { party_id: "gujarat-solvents", ref: "EXP-0418", title: "Cargo-ready photos", in: 3 * HOUR },
  { party_id: "rajkot-forge", ref: "EXP-0426", title: "Dispatch call", in: 5 * DAY },
  { party_id: "busan-textile", ref: "EXP-0409", title: "Consignee address for the BL", in: 2 * DAY },
];

/** Payments due from customers on shipments. Days from now; negative = overdue. */
export const PAYMENTS_DUE: { party_id: string; ref: string; title: string; in: number; amount: Money }[] = [
  { party_id: "rhein-chemie", ref: "EXP-0393", title: "Payment due (CAD)", in: 6, amount: usd("71000.00") },
  { party_id: "scheldt-chemicals", ref: "EXP-0398", title: "Payment due (DP)", in: 17, amount: usd("74000.00") },
  { party_id: "al-noor-foodstuff", ref: "EXP-0412", title: "Payment due (CAD)", in: 12, amount: usd("47000.00") },
  { party_id: "busan-textile", ref: "EXP-0409", title: "LC 60 days matures", in: 77, amount: usd("82500.00") },
];
