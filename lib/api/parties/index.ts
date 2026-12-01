import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { RULE_SOURCE_CONFIRMED, partiesFixture } from "./fixtures";
import type { MemoryItem, PartiesList, PartiesQuery, PartiesViewPreferences, PartyDetail, PartyPatch, PartyRow, PartyType } from "./types";

export type * from "./types";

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
  viewPreferences: () => request("/me/view-preferences/parties"),
  saveViewPreferences: (prefs) => request("/me/view-preferences/parties", { method: "PUT", body: prefs }),
};

/* ---------------- mock adapter: module-level state ---------------- */

const DEFAULT_PREFS: PartiesViewPreferences = { layout: "split", group_by: "type", show_empty: false };

let db: ReturnType<typeof partiesFixture> | null = null;
let prefs: PartiesViewPreferences = { ...DEFAULT_PREFS };
let ruleSeq = 0;

function store() {
  db ??= partiesFixture();
  return db;
}

/** Test helper: back to the fixture state. */
export function resetPartiesMock() {
  db = null;
  prefs = { ...DEFAULT_PREFS };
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
    preferred_channel: p.preferred_channel, languages: p.languages, hours: p.hours, headline: p.headline,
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
  const party = findParty(m.party_id);
  party.memory_pending = store().memory.filter((x) => x.party_id === party.id && x.status === "proposed").length;
  party.document_rules =
    status === "rejected"
      ? party.document_rules.filter((r) => r.memory_id !== id)
      : party.document_rules.map((r) => (r.memory_id === id ? { ...r, source: RULE_SOURCE_CONFIRMED } : r));
  return m;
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
  confirmMemory: async (id) => mockResponse(decide(id, "confirmed")),
  rejectMemory: async (id) => mockResponse(decide(id, "rejected")),
  viewPreferences: () => mockResponse(prefs),
  saveViewPreferences: (next) => {
    prefs = { ...next };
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
