/**
 * LEGACY parties layer (pre-contract shapes) kept so the current Parties screens compile until stage 2 rebuilds
 * them on the typed layer in `lib/api/parties` (index.ts). Do not add to it; delete it with the old screens.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { DAY } from "@/lib/api/core/mock";
import { ordersApi, STAGE_NAME } from "@/lib/api/orders";
import { dayKey } from "@/lib/dates";
import { PARTY_SHIPMENTS, PAYMENTS_DUE, RULE_SOURCE_CONFIRMED, SHIPMENTS, SHIPMENT_FOLLOW_UPS, partiesFixture } from "./fixtures";
import { channelChangeRefusal, typeChangeRefusal } from "./rules";
import type { MemoryItem, PartiesList, PartiesQuery, PartiesViewPreferences, PartyDetail, PartyEvent, PartyPatch, PartyRow, PartySchedule, PartyType, PartyWindow } from "./types";

export type * from "./types";
export { channelChangeRefusal, typeChangeRefusal } from "./rules";

export const PARTY_TYPES: { key: PartyType; label: string; plural: string }[] = [
  { key: "customer", label: "Customer", plural: "Customers" },
  { key: "supplier", label: "Supplier", plural: "Suppliers" },
  { key: "forwarder", label: "Forwarder", plural: "Forwarders" },
  { key: "cha", label: "CHA", plural: "CHAs" },
  { key: "bank", label: "Bank", plural: "Banks" },
  { key: "carrier", label: "Carrier", plural: "Carriers" },
];

export interface PartiesApi {
  list(query: PartiesQuery): Promise<PartiesList>;
  get(id: string): Promise<PartyDetail>;
  update(id: string, patch: PartyPatch): Promise<PartyDetail>;
  memory(partyId: string): Promise<MemoryItem[]>;
  /** A confirmed fact is used (and cited) in drafts from now on. */
  confirmMemory(id: string): Promise<MemoryItem>;
  /** A rejected fact is never used. */
  rejectMemory(id: string): Promise<MemoryItem>;
  /** Open orders and shipments per party, with follow-ups, payments, sailings and fact reviews due. */
  schedule(): Promise<PartySchedule[]>;
  viewPreferences(): Promise<PartiesViewPreferences>;
  saveViewPreferences(prefs: PartiesViewPreferences): Promise<PartiesViewPreferences>;
}

const enc = encodeURIComponent;

const http: PartiesApi = {
  list: (q) => request("/parties", { query: { type: q.type, q: q.q } }),
  get: (id) => request(`/parties/${enc(id)}`),
  update: (id, patch) => request(`/parties/${enc(id)}`, { method: "PATCH", body: patch }),
  memory: (id) => request(`/parties/${enc(id)}/memory`),
  confirmMemory: (id) => request(`/memory/${enc(id)}/confirm`, { method: "POST" }),
  rejectMemory: (id) => request(`/memory/${enc(id)}/reject`, { method: "POST" }),
  // TODO(verify): not in backend brief §5 — feeds the Timeline and Calendar views.
  schedule: () => request("/parties/schedule"),
  viewPreferences: () => request("/me/view-preferences/parties"),
  saveViewPreferences: (prefs) => request("/me/view-preferences/parties", { method: "PUT", body: prefs }),
};

/* ---------------- mock adapter: module-level state ---------------- */

const DEFAULT_PREFS: PartiesViewPreferences = { layout: "split", group_by: "type", show_empty: false };

let db: ReturnType<typeof partiesFixture> | null = null;
let prefs: PartiesViewPreferences = { ...DEFAULT_PREFS };
let ruleSeq = 0;

/** The mock keeps the view in localStorage, so it survives a reload like the backend's saved view does. */
const PREF_KEY = "eximflow.view-preferences.parties";

function readPrefs(): PartiesViewPreferences {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(PREF_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<PartiesViewPreferences>) } : prefs;
  } catch {
    return prefs;
  }
}

function writePrefs(next: PartiesViewPreferences | null) {
  try {
    if (next) window.localStorage.setItem(PREF_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(PREF_KEY);
  } catch {
    // storage unavailable: keep it for this session only
  }
}

function store() {
  db ??= partiesFixture();
  return db;
}

/** Test helper: back to the fixture state. */
export function resetPartiesMock() {
  db = null;
  prefs = { ...DEFAULT_PREFS };
  writePrefs(null);
  ruleSeq = 0;
}

function findParty(id: string): PartyDetail {
  return store().parties.find((p) => p.id === id) ?? mockNotFound(`Party ${id}`);
}

function findMemory(id: string): MemoryItem {
  return store().memory.find((m) => m.id === id) ?? mockNotFound(`Learned fact ${id}`);
}

function toRow(p: PartyDetail): PartyRow {
  return {
    id: p.id, name: p.name, type: p.type, city: p.city, country: p.country, identifiers: p.identifiers, open_count: p.open_count,
    preferred_channel: p.preferred_channel, reachable_channels: p.reachable_channels, languages: p.languages, hours: p.hours, headline: p.headline,
    primary_contact: p.primary_contact, memory_pending: p.memory_pending,
  };
}

export function matchesParty(p: PartyRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [p.name, p.city, p.country, p.primary_contact ?? "", ...p.identifiers.map((i) => i.value)].join(" ").toLowerCase().includes(s);
}

function decide(id: string, status: "confirmed" | "rejected"): MemoryItem {
  const m = findMemory(id);
  if (m.status !== "proposed") throw new Error("This fact was already decided");
  m.status = status;
  m.decided_at = new Date().toISOString();
  m.review_by = null;
  const party = findParty(m.party_id);
  party.memory_pending = store().memory.filter((x) => x.party_id === party.id && x.status === "proposed").length;
  party.document_rules =
    status === "rejected"
      ? party.document_rules.filter((r) => r.memory_id !== id)
      : party.document_rules.map((r) => (r.memory_id === id ? { ...r, source: RULE_SOURCE_CONFIRMED } : r));
  return m;
}

const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

/** Schedule from the parties fixtures plus the live orders (so a stage move on Orders shows up here). */
async function buildSchedule(): Promise<PartySchedule[]> {
  const orders = (await ordersApi.list({ view: "all", group_by: "stage" })).groups.flatMap((g) => g.items);
  return store().parties.map((p) => {
    const windows: PartyWindow[] = [];
    const events: PartyEvent[] = [];
    for (const o of orders.filter((x) => x.party_id === p.id)) {
      const end = o.dates.requested_delivery ?? o.dates.quote_valid_until;
      if (end) windows.push({ id: `${o.id}-window`, kind: "order", ref: o.ref, label: `${o.ref} · ${STAGE_NAME[o.stage]}`, start: o.dates.received_at, end: `${end}T12:00:00Z` });
      if (o.dates.follow_up_due) events.push({ id: `${o.id}-follow-up`, kind: "follow_up", at: o.dates.follow_up_due, title: "Follow up on quotation", ref: o.ref });
      if (o.dates.advance_due) events.push({ id: `${o.id}-advance`, kind: "payment_due", at: o.dates.advance_due, title: "Advance due", ref: o.ref });
    }
    for (const ref of PARTY_SHIPMENTS[p.id] ?? []) {
      const s = SHIPMENTS[ref];
      const etd = at(s.etd);
      const eta = at(s.etd + s.transit);
      windows.push({ id: `${p.id}-${ref}`, kind: "shipment", ref, label: `${ref} · ${s.cargo}`, start: at(s.etd - 6), end: eta });
      events.push({ id: `${p.id}-${ref}-sails`, kind: "sailing", at: etd, title: "Sails", ref });
      events.push({ id: `${p.id}-${ref}-arrives`, kind: "arrival", at: eta, title: "Arrives", ref });
    }
    for (const f of SHIPMENT_FOLLOW_UPS.filter((x) => x.party_id === p.id)) {
      events.push({ id: `${p.id}-${f.ref}-follow-up`, kind: "follow_up", at: new Date(Date.now() + f.in).toISOString(), title: f.title, ref: f.ref });
    }
    for (const pay of PAYMENTS_DUE.filter((x) => x.party_id === p.id)) {
      events.push({ id: `${p.id}-${pay.ref}-payment`, kind: "payment_due", at: dayKey(at(pay.in)), title: pay.title, ref: pay.ref, amount: pay.amount });
    }
    for (const m of store().memory.filter((x) => x.party_id === p.id && x.status === "proposed" && x.review_by)) {
      events.push({ id: `${m.id}-review`, kind: "fact_review", at: dayKey(m.review_by as string), title: "Confirm learned fact", ref: null });
    }
    return { party_id: p.id, windows, events };
  });
}

const mock: PartiesApi = {
  list: (q) => {
    const all = store().parties.map(toRow).filter((p) => matchesParty(p, q.q ?? ""));
    const counts = { all: all.length } as PartiesList["counts"];
    for (const t of PARTY_TYPES) counts[t.key] = all.filter((p) => p.type === t.key).length;
    return mockResponse({ items: q.type ? all.filter((p) => p.type === q.type) : all, next_cursor: null, counts });
  },
  get: async (id) => mockResponse(findParty(id)),
  update: async (id, patch) => {
    const p = findParty(id);
    if (patch.type) {
      const reason = typeChangeRefusal(p, patch.type);
      if (reason) throw new ApiError({ title: "Conflict", status: 409, detail: reason });
    }
    if (patch.preferred_channel) {
      const reason = channelChangeRefusal(p, patch.preferred_channel);
      if (reason) throw new ApiError({ title: "Invalid", status: 422, detail: reason });
    }
    if (patch.type) p.type = patch.type;
    if (patch.preferred_channel) p.preferred_channel = patch.preferred_channel;
    if (patch.document_rules) {
      p.document_rules = patch.document_rules.map((r) => {
        if (r.id) {
          const prev = p.document_rules.find((x) => x.id === r.id);
          return { id: r.id, text: r.text, source: r.source ?? prev?.source ?? "Set by you", memory_id: r.memory_id ?? prev?.memory_id };
        }
        ruleSeq += 1;
        return { id: `rule-${p.id}-new-${ruleSeq}`, text: r.text, source: r.source ?? "Set by you" };
      });
    }
    return mockResponse(p);
  },
  memory: async (partyId) => {
    findParty(partyId);
    return mockResponse(store().memory.filter((m) => m.party_id === partyId));
  },
  schedule: async () => mockResponse(await buildSchedule()),
  confirmMemory: async (id) => mockResponse(decide(id, "confirmed")),
  rejectMemory: async (id) => mockResponse(decide(id, "rejected")),
  viewPreferences: () => mockResponse(readPrefs()),
  saveViewPreferences: (next) => {
    prefs = { ...next };
    writePrefs(prefs);
    return mockResponse(prefs);
  },
};

export const partiesApi = pickAdapter({ mock, http });

/* ---------------- query keys + hooks ---------------- */

export const partiesKeys = {
  all: ["parties"] as const,
  lists: () => [...partiesKeys.all, "list"] as const,
  list: (q: PartiesQuery) => [...partiesKeys.lists(), q] as const,
  detail: (id: string) => [...partiesKeys.all, "detail", id] as const,
  memory: (id: string) => [...partiesKeys.all, "memory", id] as const,
  schedule: () => [...partiesKeys.all, "schedule"] as const,
  prefs: () => [...partiesKeys.all, "view-preferences"] as const,
};

export function useParties(query: PartiesQuery) {
  return useQuery({ queryKey: partiesKeys.list(query), queryFn: () => partiesApi.list(query), placeholderData: keepPreviousData });
}

export function useParty(id: string | null) {
  return useQuery({ queryKey: partiesKeys.detail(id ?? ""), queryFn: () => partiesApi.get(id as string), enabled: !!id });
}

export function usePartyMemory(id: string | null) {
  return useQuery({ queryKey: partiesKeys.memory(id ?? ""), queryFn: () => partiesApi.memory(id as string), enabled: !!id });
}

export function usePartySchedule(enabled = true) {
  return useQuery({ queryKey: partiesKeys.schedule(), queryFn: partiesApi.schedule, enabled });
}

/** Apply a board move to a cached directory page: the row changes and the per-type counts follow. */
export function patchList(list: PartiesList, id: string, patch: Pick<PartyPatch, "type" | "preferred_channel">, filterType?: PartyType): PartiesList {
  const row = list.items.find((p) => p.id === id);
  if (!row) return list;
  const next = { ...row, ...(patch.type && { type: patch.type }), ...(patch.preferred_channel && { preferred_channel: patch.preferred_channel }) };
  const counts = { ...list.counts };
  if (patch.type && patch.type !== row.type) {
    counts[row.type] -= 1;
    counts[patch.type] += 1;
  }
  const items = list.items.map((p) => (p.id === id ? next : p)).filter((p) => !filterType || p.type === filterType);
  return { ...list, items, counts };
}

/**
 * Reclassify a party or change its preferred channel from the board. Every cached directory page updates at once;
 * if the server refuses, they go back. Settles by refetching the directory, the party and the schedule.
 */
export function useMoveParty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Pick<PartyPatch, "type" | "preferred_channel"> }) => partiesApi.update(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: partiesKeys.lists() });
      const prev = qc.getQueriesData<PartiesList>({ queryKey: partiesKeys.lists() });
      for (const [key, data] of prev) {
        const q = key[2] as PartiesQuery | undefined;
        if (data) qc.setQueryData<PartiesList>(key, patchList(data, id, patch, q?.type));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSuccess: (party) => qc.setQueryData(partiesKeys.detail(party.id), party),
    onSettled: (_r, _e, v) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: partiesKeys.lists() }),
        qc.invalidateQueries({ queryKey: partiesKeys.detail(v.id) }),
        qc.invalidateQueries({ queryKey: partiesKeys.schedule() }),
      ]),
  });
}

export function usePartiesViewPreferences() {
  return useQuery({ queryKey: partiesKeys.prefs(), queryFn: partiesApi.viewPreferences, staleTime: Infinity });
}

export function useSavePartiesViewPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: partiesApi.saveViewPreferences,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: partiesKeys.prefs() });
      const prev = qc.getQueryData<PartiesViewPreferences>(partiesKeys.prefs());
      qc.setQueryData(partiesKeys.prefs(), next);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(partiesKeys.prefs(), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: partiesKeys.prefs() }),
  });
}

/** Confirm or reject a learned fact; refreshes the fact list, the party (rules, counts) and the directory. */
export function useDecideMemory(partyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "confirm" | "reject" }) =>
      decision === "confirm" ? partiesApi.confirmMemory(id) : partiesApi.rejectMemory(id),
    onMutate: async ({ id, decision }) => {
      await qc.cancelQueries({ queryKey: partiesKeys.memory(partyId) });
      const prev = qc.getQueryData<MemoryItem[]>(partiesKeys.memory(partyId));
      qc.setQueryData<MemoryItem[]>(partiesKeys.memory(partyId), (list) =>
        list?.map((m) => (m.id === id ? { ...m, status: decision === "confirm" ? "confirmed" : "rejected" } : m)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(partiesKeys.memory(partyId), ctx.prev),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: partiesKeys.memory(partyId) }),
        qc.invalidateQueries({ queryKey: partiesKeys.detail(partyId) }),
        qc.invalidateQueries({ queryKey: partiesKeys.lists() }),
        qc.invalidateQueries({ queryKey: partiesKeys.schedule() }),
      ]),
  });
}

export function useUpdateParty(partyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: PartyPatch) => partiesApi.update(partyId, patch),
    onSuccess: (party) => {
      qc.setQueryData(partiesKeys.detail(partyId), party);
      return qc.invalidateQueries({ queryKey: partiesKeys.lists() });
    },
  });
}
