/**
 * Synthetic risk fixtures: the seven official screening lists with current versions, invented listed entries
 * (no real sanctioned party appears here), screenings across Meridian's counterparties with pending, cleared and
 * confirmed matches, insurance policies (marine open cover, single voyage, credit) and declarations. Times are
 * relative to now.
 */
import { DAY, dayFromNow, fromNow } from "@/lib/api/core/mock";
import { DEMO_IDENTITIES } from "@/lib/auth/demo";
import { declarationFigures, policyStatus } from "../logic/insurance";
import { omit } from "../mock-kit";
import type {
  InsuranceDeclaration,
  InsurancePolicy,
  ListEntry,
  ScreeningList,
  ScreeningListCode,
  ScreeningMatch,
  Screening,
  ScreeningTrigger,
} from "../types";
import { PARTIES, SHIPMENTS, type PartyKey } from "./world";

const owner = DEMO_IDENTITIES.demo_owner;
const finance = DEMO_IDENTITIES.demo_finance;
const ops = DEMO_IDENTITIES.demo_ops;

/* ---------------- lists ---------------- */

const LIST_META: Record<Exclude<ScreeningListCode, "fake">, Omit<ScreeningList, "code" | "current_version"> & { entries: number; label: string; ageDays: number }> = {
  us_csl: { name: "US Consolidated Screening List", publisher: "US International Trade Administration", source_url: "https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.json", licence: "US public domain (ITA data catalogue)", licence_verified: true, entries: 13_412, label: "2026-12-01", ageDays: 1 },
  uk_sl: { name: "UK Sanctions List", publisher: "Foreign, Commonwealth & Development Office", source_url: "https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.xml", licence: "Open Government Licence v3.0", licence_verified: true, entries: 4_871, label: "2026-11-28", ageDays: 4 },
  un_sc: { name: "UN Security Council Consolidated List", publisher: "United Nations Security Council", source_url: "https://scsanctions.un.org/resources/xml/en/consolidated.xml", licence: "UN terms of use (permission needed)", licence_verified: false, entries: 1_006, label: "2026-11-21", ageDays: 11 },
  eu_fsf: { name: "EU Financial Sanctions Files", publisher: "European Commission (DG FISMA)", source_url: "https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content", licence: "Commission reuse decision 2011/833/EU (CC BY 4.0)", licence_verified: true, entries: 5_633, label: "2026-12-02", ageDays: 0 },
  ca_sema: { name: "Consolidated Canadian Autonomous Sanctions List", publisher: "Global Affairs Canada", source_url: "https://www.international.gc.ca/world-monde/assets/office_docs/international_relations-relations_internationales/sanctions/sema-lmes.xml", licence: "Open Government Licence - Canada 2.0", licence_verified: true, entries: 3_920, label: "2026-11-26", ageDays: 6 },
  au_dfat: { name: "Australian Sanctions Consolidated List", publisher: "Department of Foreign Affairs and Trade", source_url: "https://www.dfat.gov.au/sites/default/files/Australian_Sanctions_Consolidated_List.xlsx", licence: "Creative Commons Attribution 4.0", licence_verified: true, entries: 2_417, label: "2026-11-30", ageDays: 2 },
  ch_seco: { name: "Swiss sanctions list", publisher: "State Secretariat for Economic Affairs (SECO)", source_url: "https://www.sesam.search.admin.ch/sesam-search-web/pages/downloadXmlGesamtliste.xhtml", licence: "admin.ch terms (reproduction needs written consent)", licence_verified: false, entries: 4_102, label: "2026-11-29", ageDays: 3 },
};

export function listsSeed(): ScreeningList[] {
  return (Object.keys(LIST_META) as Exclude<ScreeningListCode, "fake">[]).map((code) => {
    const m = LIST_META[code];
    return {
      code,
      name: m.name,
      publisher: m.publisher,
      source_url: m.source_url,
      licence: m.licence,
      licence_verified: m.licence_verified,
      current_version: { id: `lv_${code}_${m.label}`, label: m.label, published_at: fromNow(-m.ageDays * DAY - 6 * 3_600_000), fetched_at: fromNow(-m.ageDays * DAY), entry_count: m.entries },
    };
  });
}

/** The version label each list had before its latest update (older screenings used it). */
export const PREVIOUS_LABEL: Record<string, string> = { us_csl: "2026-11-24", uk_sl: "2026-11-14", un_sc: "2026-10-30", eu_fsf: "2026-11-25", ca_sema: "2026-11-12", au_dfat: "2026-11-16", ch_seco: "2026-11-15" };

/* ---------------- listed entries (synthetic) ---------------- */

type EntrySeed = Omit<ListEntry, "list_version_label" | "matched_name" | "name_kind" | "alias_strength"> & { names: { name: string; kind: ListEntry["name_kind"]; strength?: ListEntry["alias_strength"] }[] };

/** Invented listed parties for the demo matcher. None is a real listing. */
export const ENTRIES: EntrySeed[] = [
  { entry_id: "us_csl:SYN-40117", list_code: "us_csl", primary_name: "Kaspian Petroleum Shipping Holding", names: [{ name: "Kaspian Petroleum Shipping Holding", kind: "primary" }, { name: "KPS Holding", kind: "alias", strength: "weak" }], entity_type: "entity", programmes: ["Synthetic programme A (demo)"], countries: ["AZ", "AE"], listed_on: dayFromNow(-420), remarks: "Synthetic demo entry. Vessel operator.", source_url: null },
  { entry_id: "uk_sl:SYN-RUS0981", list_code: "uk_sl", primary_name: "Baltic Petro Logistics", names: [{ name: "Baltic Petro Logistics", kind: "primary" }, { name: "Petrotrade Baltic OU", kind: "former" }], entity_type: "entity", programmes: ["Synthetic regime B (demo)"], countries: ["EE", "LV"], listed_on: dayFromNow(-160), remarks: "Synthetic demo entry.", source_url: null },
  { entry_id: "eu_fsf:SYN-EU-22841", list_code: "eu_fsf", primary_name: "Al-Noor Polymer Trading Company", names: [{ name: "Al-Noor Polymer Trading Company", kind: "primary" }], entity_type: "entity", programmes: ["Synthetic regime C (demo)"], countries: ["SY"], listed_on: dayFromNow(-900), remarks: "Synthetic demo entry. Registered in a different country than the party.", source_url: null },
  { entry_id: "un_sc:SYN-QDe.311", list_code: "un_sc", primary_name: "Savanna Agro Supplies Network", names: [{ name: "Savanna Agro Supplies Network", kind: "primary" }], entity_type: "entity", programmes: ["Synthetic committee D (demo)"], countries: ["SO"], listed_on: dayFromNow(-2100), remarks: "Synthetic demo entry.", source_url: null },
  { entry_id: "ca_sema:SYN-7731", list_code: "ca_sema", primary_name: "Anadolu Kimya Sanayi Holding", names: [{ name: "Anadolu Kimya Sanayi Holding", kind: "primary" }], entity_type: "entity", programmes: ["Synthetic measure E (demo)"], countries: ["TR"], listed_on: dayFromNow(-75), remarks: "Synthetic demo entry.", source_url: null },
  { entry_id: "au_dfat:SYN-1290", list_code: "au_dfat", primary_name: "Mekong Strategic Materials Corporation", names: [{ name: "Mekong Strategic Materials Corporation", kind: "primary" }], entity_type: "entity", programmes: ["Synthetic regime F (demo)"], countries: ["KP"], listed_on: dayFromNow(-1300), remarks: "Synthetic demo entry.", source_url: null },
  { entry_id: "ch_seco:SYN-55102", list_code: "ch_seco", primary_name: "Viktor Andrejevich Stolnik", names: [{ name: "Viktor Andrejevich Stolnik", kind: "primary" }, { name: "Виктор Андреевич Стольник", kind: "original_script" }], entity_type: "individual", programmes: ["Synthetic ordinance G (demo)"], countries: ["BY"], listed_on: dayFromNow(-500), remarks: "Synthetic demo entry.", source_url: null },
];

export function entryFor(seed: EntrySeed, nameIndex = 0, versionLabel?: string): ListEntry {
  const n = seed.names[nameIndex] ?? seed.names[0];
  const rest = omit(seed, ["names"]);
  return { ...rest, list_version_label: versionLabel ?? LIST_META[seed.list_code as Exclude<ScreeningListCode, "fake">].label, matched_name: n.name, name_kind: n.kind, alias_strength: n.strength ?? "strong" };
}

/* ---------------- screenings ---------------- */

const ALL_LISTS = (labels: "current" | "previous") =>
  (Object.keys(LIST_META) as Exclude<ScreeningListCode, "fake">[]).map((code) => ({ code, version_label: labels === "current" ? LIST_META[code].label : PREVIOUS_LABEL[code] }));

const scrId = (n: number) => `0190f0d4-3000-7000-9000-${String(n).padStart(12, "0")}`;
const matchId = (n: number) => `0190f0d4-3100-7000-9000-${String(n).padStart(12, "0")}`;

export interface ScreeningsSeed {
  screenings: Screening[];
  matches: ScreeningMatch[];
}

export function screeningsSeed(): ScreeningsSeed {
  const screenings: Screening[] = [];
  const matches: ScreeningMatch[] = [];
  let n = 0;
  let m = 0;

  function add(key: PartyKey, trigger: ScreeningTrigger, agoDays: number, opts: { previous?: boolean; by?: typeof owner | null; context?: Screening["context"]; hits?: { entry: number; nameIndex?: number; score: string; type: ScreeningMatch["match_type"]; status: ScreeningMatch["status"]; reason?: string; by?: typeof owner; decidedAgo?: number }[] } = {}) {
    n += 1;
    const p = PARTIES[key];
    const id = scrId(n);
    const hits = opts.hits ?? [];
    const lists = ALL_LISTS(opts.previous ? "previous" : "current");
    for (const h of hits) {
      m += 1;
      const seed = ENTRIES[h.entry];
      matches.push({
        id: matchId(m),
        screening_id: id,
        party_id: p.id,
        name_screened: h.nameIndex === 1 && "former_names" in p ? (p.former_names?.[0] ?? p.name) : p.name,
        entry: entryFor(seed, h.nameIndex ?? 0, lists.find((l) => l.code === seed.list_code)?.version_label),
        score: h.score,
        match_type: h.type,
        status: h.status,
        decided_by: h.status === "pending" ? null : (h.by ?? owner).userId,
        decided_by_name: h.status === "pending" ? null : (h.by ?? owner).name,
        decided_at: h.status === "pending" ? null : fromNow(-(h.decidedAgo ?? agoDays - 0.2) * DAY),
        reason: h.status === "pending" ? null : (h.reason ?? null),
        version: h.status === "pending" ? 1 : 2,
      });
    }
    const by = opts.by === undefined ? null : opts.by;
    screenings.push({
      id,
      party_id: p.id,
      party_name: p.name,
      party_country: p.country,
      names_screened: [p.name, ...("former_names" in p ? (p.former_names ?? []) : [])],
      lists,
      trigger,
      context: opts.context ?? null,
      status: hits.length ? "potential_match" : "clear",
      match_count: hits.length,
      pending_count: hits.filter((h) => h.status === "pending").length,
      screened_at: fromNow(-agoDays * DAY),
      screened_by: by?.userId ?? null,
      screened_by_name: by?.name ?? null,
    });
  }

  const s1 = SHIPMENTS[0];
  // First screenings when the parties were created (older list versions).
  add("rhein", "party_created", 210, { previous: true });
  add("verde", "party_created", 190, { previous: true });
  add("savanna", "party_created", 160, {
    previous: true,
    hits: [{ entry: 3, score: "0.90", type: "possible", status: "cleared", by: finance, reason: "Different company: listed entity is in Somalia, ours is registered in Nairobi (KE company no. PVT-2019-88412) with a different address and directors." }],
  });
  add("mekong", "party_created", 150, { previous: true });
  add("lakeshore", "party_created", 140, { previous: true });
  add("gujarat", "party_created", 300, { previous: true });
  add("jiangsu", "party_created", 280, { previous: true });
  add("andes", "party_created", 120, { previous: true });
  add("blueharbour", "party_created", 330, { previous: true });
  add("northsea", "party_created", 260, { previous: true });
  add("portline", "party_created", 340, { previous: true });
  add("dubaicb", "party_created", 95, { previous: true });
  add("sunda", "party_created", 60, { previous: true });
  // A party change and manual re-checks.
  add("noor", "party_changed", 44, {
    previous: true,
    by: ops,
    hits: [{ entry: 2, score: "0.95", type: "strong", status: "cleared", by: owner, reason: "Not the listed company: the listed entity is registered in Syria; Al Noor Polymers is a Dubai free-zone company (licence 4471029) we have traded with since 2023." }],
  });
  add("rhein", "manual", 30, { by: owner });
  // List updates re-screen every live party against the current versions.
  add("rhein", "list_update", 1);
  add("verde", "list_update", 1);
  add("savanna", "list_update", 1, {
    hits: [{ entry: 3, score: "0.90", type: "possible", status: "cleared", by: finance, decidedAgo: 0.8, reason: "Same entry cleared before (16 Jun): Somalia-registered entity, unrelated to our Nairobi buyer." }],
  });
  add("mekong", "list_update", 2, {
    hits: [{ entry: 5, score: "0.87", type: "possible", status: "pending" }],
  });
  add("lakeshore", "list_update", 1);
  add("noor", "list_update", 0.5, {
    hits: [{ entry: 2, score: "0.95", type: "strong", status: "pending" }],
  });
  add("anatolia", "party_created", 6, {
    by: ops,
    hits: [{ entry: 4, score: "0.88", type: "possible", status: "confirmed", by: owner, decidedAgo: 5, reason: "Confirmed with the buyer's registry extract: Anadolu Kimya Dış Ticaret is a subsidiary of the listed holding. No new orders until legal advises." }],
  });
  add("baltic", "party_created", 3, {
    by: ops,
    hits: [{ entry: 1, nameIndex: 1, score: "1.00", type: "exact", status: "pending" }],
  });
  add("caspian", "order_confirmation", 0.2, {
    by: owner,
    context: { subject_type: "sales_order", subject_id: "0190f0d4-5000-7000-9000-000000000331", ref: "SO-2026-0336" },
    hits: [{ entry: 0, score: "0.89", type: "possible", status: "pending" }],
  });
  add("rhein", "document_finalization", 11, { context: { subject_type: "shipment", subject_id: s1.id, ref: s1.ref } });
  add("blueharbour", "list_update", 1);
  add("gujarat", "list_update", 1);
  return { screenings, matches };
}

/* ---------------- insurance ---------------- */

const polId = (n: number) => `0190f0d4-4000-7000-9000-${String(n).padStart(12, "0")}`;
const decId = (n: number) => `0190f0d4-4100-7000-9000-${String(n).padStart(12, "0")}`;

export const POLICY_IDS = { open: polId(1), single: polId(2), credit: polId(3), lapsed: polId(4) };

export function policiesSeed(): InsurancePolicy[] {
  const base = { declared_total: { amount: "0.00", currency: "USD" }, declarations_count: 0, open_claims_count: 0, archived_at: null, version: 3, created_at: fromNow(-210 * DAY), updated_at: fromNow(-12 * DAY) };
  const rows: InsurancePolicy[] = [
    {
      ...base,
      id: POLICY_IDS.open, kind: "marine_open", policy_no: "HMI/MOC/26/00417", insurer_party_id: PARTIES.harbourline.id, insurer_name: PARTIES.harbourline.name, broker_name: "Calder & Finch Brokers", currency: "USD",
      valid_from: dayFromNow(-200), valid_to: dayFromNow(165), status: "active",
      marine: {
        clauses: ["icc_a", "war", "strikes"], modes: ["sea", "air", "road"],
        per_shipment_limit: { amount: "750000.00", currency: "USD" }, annual_limit: { amount: "12000000.00", currency: "USD" },
        rate_pct: "0.0750", min_premium: { amount: "25.00", currency: "USD" }, deductible: { kind: "amount", amount: "500.00", percent: null },
        uplift_pct: "10", declare_within_days: 2, notice_days: 30,
      },
      credit: null, notes: "Open cover, warehouse to warehouse. Declarations by the 5th of the following month for road.",
    },
    {
      ...base,
      id: POLICY_IDS.single, kind: "marine_single", policy_no: "HMI/SV/26/01192", insurer_party_id: PARTIES.harbourline.id, insurer_name: PARTIES.harbourline.name, broker_name: null, currency: "EUR",
      valid_from: dayFromNow(-12), valid_to: dayFromNow(20), status: "active", declared_total: { amount: "0.00", currency: "EUR" },
      marine: {
        clauses: ["icc_a", "war"], modes: ["sea"],
        per_shipment_limit: { amount: "220000.00", currency: "EUR" }, annual_limit: null,
        rate_pct: "0.1100", min_premium: { amount: "75.00", currency: "EUR" }, deductible: { kind: "percent", amount: null, percent: "0.5" },
        uplift_pct: "10", declare_within_days: 0, notice_days: 14,
      },
      credit: null, notes: "Single voyage for the Hamburg project cargo (buyer asked for EUR cover).",
    },
    {
      ...base,
      id: POLICY_IDS.credit, kind: "credit", policy_no: "NCA-CR-2026-3381", insurer_party_id: PARTIES.northstar.id, insurer_name: PARTIES.northstar.name, broker_name: "Calder & Finch Brokers", currency: "USD",
      valid_from: dayFromNow(-120), valid_to: dayFromNow(245), status: "active",
      marine: null,
      credit: {
        insured_pct: "90", max_credit_days: 120, notification_days: 60, waiting_days: 150,
        discretionary_limit: { amount: "50000.00", currency: "USD" },
        buyer_limits: [
          { id: "bl_01", party_id: PARTIES.rhein.id, party_name: PARTIES.rhein.name, country: "DE", limit: { amount: "400000.00", currency: "USD" }, status: "approved", valid_to: dayFromNow(245) },
          { id: "bl_02", party_id: PARTIES.noor.id, party_name: PARTIES.noor.name, country: "AE", limit: { amount: "250000.00", currency: "USD" }, status: "approved", valid_to: dayFromNow(245) },
          { id: "bl_03", party_id: PARTIES.verde.id, party_name: PARTIES.verde.name, country: "BR", limit: { amount: "150000.00", currency: "USD" }, status: "pending", valid_to: null },
          { id: "bl_04", party_id: PARTIES.savanna.id, party_name: PARTIES.savanna.name, country: "KE", limit: { amount: "60000.00", currency: "USD" }, status: "approved", valid_to: dayFromNow(90) },
          { id: "bl_05", party_id: PARTIES.mekong.id, party_name: PARTIES.mekong.name, country: "VN", limit: { amount: "120000.00", currency: "USD" }, status: "refused", valid_to: null },
          { id: "bl_06", party_id: PARTIES.lakeshore.id, party_name: PARTIES.lakeshore.name, country: "US", limit: { amount: "300000.00", currency: "USD" }, status: "approved", valid_to: dayFromNow(245) },
        ],
      },
      notes: null,
    },
    {
      ...base,
      id: POLICY_IDS.lapsed, kind: "marine_open", policy_no: "HMI/MOC/25/00233", insurer_party_id: PARTIES.harbourline.id, insurer_name: PARTIES.harbourline.name, broker_name: "Calder & Finch Brokers", currency: "USD",
      valid_from: dayFromNow(-565), valid_to: dayFromNow(-201), status: "expired",
      marine: {
        clauses: ["icc_a", "war", "strikes"], modes: ["sea", "air"],
        per_shipment_limit: { amount: "600000.00", currency: "USD" }, annual_limit: { amount: "9000000.00", currency: "USD" },
        rate_pct: "0.0800", min_premium: { amount: "25.00", currency: "USD" }, deductible: { kind: "amount", amount: "500.00", percent: null },
        uplift_pct: "10", declare_within_days: 2, notice_days: 30,
      },
      credit: null, notes: "Renewed as HMI/MOC/26/00417.",
    },
  ];
  return rows.map((p) => ({ ...p, status: policyStatus(p) }));
}

export function declarationsSeed(policies: readonly InsurancePolicy[]): InsuranceDeclaration[] {
  const open = policies.find((p) => p.id === POLICY_IDS.open)!;
  const single = policies.find((p) => p.id === POLICY_IDS.single)!;
  const rows: [number, typeof SHIPMENTS[number], InsurancePolicy, string, string | null, InsuranceDeclaration["status"], string | null, boolean][] = [
    [1, SHIPMENTS[0], single, "168400.00", null, "certified", "HMI-SV-C-26-07781", false],
    [2, SHIPMENTS[1], open, "92750.00", null, "declared", null, false],
    [3, SHIPMENTS[2], open, "64300.00", "3850.00", "certified", "HMI-C-26-118842", false],
    [4, SHIPMENTS[3], open, "41980.00", null, "draft", null, false],
    [5, SHIPMENTS[4], open, "77210.00", null, "certified", "HMI-C-26-117305", false],
    [6, SHIPMENTS[5], open, "18600.00", "2940.00", "certified", "HMI-C-26-118990", true],
  ];
  return rows.map(([n, s, policy, invoice, freight, status, cert, late]) => {
    const cur = policy.currency;
    const fig = declarationFigures(policy, { incoterm: s.incoterm, invoice_value: { amount: invoice, currency: cur }, freight: freight ? { amount: freight, currency: cur } : null, uplift_pct: null });
    const declared = status !== "draft";
    return {
      id: decId(n),
      ref: `DEC-2026-${String(300 + n).padStart(4, "0")}`,
      policy_id: policy.id,
      policy_no: policy.policy_no,
      shipment_id: s.id,
      shipment_ref: s.ref,
      buyer_name: PARTIES[s.buyer].name,
      origin: `${s.origin.name}, ${s.origin.country}`,
      destination: `${s.destination.name}, ${s.destination.country}`,
      mode: s.mode,
      departure_date: s.etd,
      goods_description: s.goods,
      incoterm: s.incoterm,
      invoice_value: { amount: invoice, currency: cur },
      freight: freight ? { amount: freight, currency: cur } : null,
      ...fig,
      status,
      certificate_no: cert,
      declared_at: declared ? fromNow(-(late ? 1 : 14) * DAY) : null,
      declared_by_name: declared ? ops.name : null,
      late,
      cancel_reason: null,
      version: declared ? 3 : 1,
      archived_at: null,
      created_at: fromNow(-20 * DAY),
      updated_at: fromNow(-2 * DAY),
    };
  });
}
