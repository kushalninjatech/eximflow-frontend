import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, fromNow, mockResponse, pickAdapter, request, type Page } from "@/lib/api/core";
import {
  COUNTRY_PACKS,
  approvalLimitsFixture,
  auditFixture,
  billingFixture,
  meFixture,
  numberingFixture,
  tenantFixture,
  usersFixture,
} from "./fixtures";
import type {
  ApprovalLimit,
  AuditActor,
  AuditEntry,
  Billing,
  CountryPack,
  ExportKind,
  ExportRequest,
  InviteInput,
  Me,
  NumberingSeries,
  RoleKey,
  TeamUser,
  Tenant,
  TenantPatch,
} from "./types";

export type * from "./types";
export { ROLES, APPROVAL_KINDS, roleInfo } from "./types";

export const AUDIT_PAGE_SIZE = 8;

export interface SettingsApi {
  me(): Promise<Me>;
  countryPacks(): Promise<CountryPack[]>;
  tenant(): Promise<Tenant>;
  updateTenant(patch: TenantPatch): Promise<Tenant>;
  users(): Promise<Page<TeamUser>>;
  invite(input: InviteInput): Promise<TeamUser>;
  updateRole(id: string, role: RoleKey): Promise<TeamUser>;
  approvalLimits(): Promise<ApprovalLimit[]>;
  saveApprovalLimits(limits: ApprovalLimit[]): Promise<ApprovalLimit[]>;
  numberingSeries(): Promise<NumberingSeries[]>;
  saveNumberingSeries(series: NumberingSeries[]): Promise<NumberingSeries[]>;
  /** `q` searches actor, action, object (shipment) and approver. */
  audit(params: { cursor?: string | null; actor?: AuditActor | "all"; q?: string }): Promise<Page<AuditEntry>>;
  requestExport(kind: ExportKind): Promise<ExportRequest>;
  billing(): Promise<Billing>;
}

const http: SettingsApi = {
  me: () => request("/me"),
  countryPacks: () => request("/country-packs"),
  tenant: () => request("/tenant"),
  updateTenant: (patch) => request("/tenant", { method: "PATCH", body: patch }),
  users: () => request("/users", { query: { limit: 100 } }),
  invite: (input) => request("/users/invite", { method: "POST", body: input }),
  updateRole: (id, role) => request(`/users/${encodeURIComponent(id)}`, { method: "PATCH", body: { role } }),
  approvalLimits: async () => (await request<{ items: ApprovalLimit[] }>("/approval-limits")).items,
  saveApprovalLimits: async (limits) => (await request<{ items: ApprovalLimit[] }>("/approval-limits", { method: "PUT", body: { items: limits } })).items,
  numberingSeries: async () => (await request<{ items: NumberingSeries[] }>("/numbering-series")).items,
  saveNumberingSeries: async (series) => (await request<{ items: NumberingSeries[] }>("/numbering-series", { method: "PUT", body: { items: series } })).items,
  // TODO(verify): `q` is not in backend brief §5 for GET /audit.
  audit: ({ cursor, actor, q }) => request("/audit", { query: { cursor, actor: actor === "all" ? undefined : actor, q: q?.trim() || undefined, limit: AUDIT_PAGE_SIZE } }),
  requestExport: (kind) => request("/exports", { method: "POST", body: { kind } }),
  billing: () => request("/billing"),
};

/* ---------- mock: module-level state so mutations show up across screens ---------- */

function initialState() {
  return {
    me: meFixture(),
    tenant: tenantFixture(),
    users: usersFixture(),
    limits: approvalLimitsFixture(),
    series: numberingFixture(),
    audit: auditFixture(),
  };
}

let db = initialState();
let seq = 0;

/** Test helper: restore fixtures. */
export function resetSettingsMock() {
  db = initialState();
  seq = 0;
}

function initialsOf(nameOrEmail: string): string {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0].replace(/[._-]+/g, " ") : nameOrEmail;
  const parts = base.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

const ACTOR_WORDS: Record<AuditActor, string> = { ai: "AI", person: "person people", system: "system" };

/** Mock of the server-side audit search: actor, action, object and approver; every word must match. */
export function matchesAudit(a: AuditEntry, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [ACTOR_WORDS[a.actor], a.actor_name, a.action, a.shipment_ref, a.approved_by].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

function logAudit(action: string) {
  db.audit.unshift({ id: `aud_new_${++seq}`, at: fromNow(0), actor: "person", actor_name: db.me.name, action, shipment_ref: null, approved_by: null });
}

const mock: SettingsApi = {
  me: () => mockResponse(db.me),
  countryPacks: () => mockResponse(COUNTRY_PACKS),
  tenant: () => mockResponse(db.tenant),
  updateTenant: (patch) => {
    const { security, ...rest } = patch;
    db.tenant = { ...db.tenant, ...rest, security: { ...db.tenant.security, ...security } };
    logAudit("Updated company details");
    return mockResponse(db.tenant);
  },
  users: () => mockResponse({ items: db.users, next_cursor: null }),
  invite: async (input) => {
    const email = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      await mockResponse(null);
      throw new ApiError({ title: "Conflict", status: 409, detail: `${email} is already on your team` });
    }
    const user: TeamUser = {
      id: `usr_inv_${++seq}`,
      name: input.name?.trim() || email,
      email,
      initials: initialsOf(input.name?.trim() || email),
      role: input.role,
      status: "invited",
    };
    db.users = [...db.users, user];
    logAudit(`Invited ${email}`);
    return mockResponse(user);
  },
  updateRole: async (id, role) => {
    const user = db.users.find((u) => u.id === id);
    if (!user) throw new ApiError({ title: "Not found", status: 404, detail: "That person is no longer on your team" });
    const owners = db.users.filter((u) => u.role === "owner");
    if (user.role === "owner" && role !== "owner" && owners.length === 1) {
      await mockResponse(null);
      throw new ApiError({ title: "Unprocessable", status: 422, detail: "Every workspace needs at least one owner" });
    }
    db.users = db.users.map((u) => (u.id === id ? { ...u, role } : u));
    logAudit(`Changed ${user.name}'s role`);
    return mockResponse({ ...user, role });
  },
  approvalLimits: () => mockResponse(db.limits),
  saveApprovalLimits: (limits) => {
    db.limits = limits;
    logAudit("Updated approval limits");
    return mockResponse(db.limits);
  },
  numberingSeries: () => mockResponse(db.series),
  saveNumberingSeries: (series) => {
    db.series = series;
    logAudit("Updated numbering series");
    return mockResponse(db.series);
  },
  audit: ({ cursor, actor = "all", q = "" }) => {
    const rows = (actor === "all" ? db.audit : db.audit.filter((a) => a.actor === actor)).filter((a) => matchesAudit(a, q));
    const start = cursor ? Number(cursor) : 0;
    const items = rows.slice(start, start + AUDIT_PAGE_SIZE);
    const next = start + AUDIT_PAGE_SIZE < rows.length ? String(start + AUDIT_PAGE_SIZE) : null;
    return mockResponse({ items, next_cursor: next });
  },
  requestExport: (kind) => {
    logAudit(`Requested data export (${kind})`);
    return mockResponse({ id: `exp_${++seq}`, kind, status: "queued" as const, requested_at: fromNow(0), email: db.me.email });
  },
  billing: () => mockResponse(billingFixture()),
};

export const settingsApi = pickAdapter({ mock, http });

/* ---------- query keys + hooks ---------- */

export const settingsKeys = {
  all: ["settings"] as const,
  me: () => [...settingsKeys.all, "me"] as const,
  packs: () => [...settingsKeys.all, "country-packs"] as const,
  tenant: () => [...settingsKeys.all, "tenant"] as const,
  users: () => [...settingsKeys.all, "users"] as const,
  limits: () => [...settingsKeys.all, "approval-limits"] as const,
  series: () => [...settingsKeys.all, "numbering-series"] as const,
  audit: (actor: AuditActor | "all", q = "") => [...settingsKeys.all, "audit", actor, q] as const,
  billing: () => [...settingsKeys.all, "billing"] as const,
};

export function useMe() {
  return useQuery({ queryKey: settingsKeys.me(), queryFn: settingsApi.me, staleTime: 60_000 });
}

export function useCountryPacks() {
  return useQuery({ queryKey: settingsKeys.packs(), queryFn: settingsApi.countryPacks, staleTime: Infinity });
}

export function useTenant() {
  return useQuery({ queryKey: settingsKeys.tenant(), queryFn: settingsApi.tenant });
}

export function useUpdateTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.updateTenant,
    onSuccess: (tenant) => {
      qc.setQueryData(settingsKeys.tenant(), tenant);
      qc.invalidateQueries({ queryKey: [...settingsKeys.all, "audit"] });
    },
  });
}

export function useUsers() {
  return useQuery({ queryKey: settingsKeys.users(), queryFn: settingsApi.users });
}

export function useInviteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.invite,
    onSuccess: () => qc.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

export function useUpdateUserRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: RoleKey }) => settingsApi.updateRole(id, role),
    onSettled: () => qc.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

export function useApprovalLimits() {
  return useQuery({ queryKey: settingsKeys.limits(), queryFn: settingsApi.approvalLimits });
}

export function useSaveApprovalLimits() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.saveApprovalLimits,
    onSuccess: (limits) => {
      qc.setQueryData(settingsKeys.limits(), limits);
      qc.invalidateQueries({ queryKey: [...settingsKeys.all, "audit"] });
    },
  });
}

export function useNumberingSeries() {
  return useQuery({ queryKey: settingsKeys.series(), queryFn: settingsApi.numberingSeries });
}

export function useSaveNumberingSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.saveNumberingSeries,
    onSuccess: (series) => {
      qc.setQueryData(settingsKeys.series(), series);
      qc.invalidateQueries({ queryKey: [...settingsKeys.all, "audit"] });
    },
  });
}

export function useAuditLog(actor: AuditActor | "all", q = "") {
  const query = q.trim();
  return useInfiniteQuery({
    queryKey: settingsKeys.audit(actor, query),
    queryFn: ({ pageParam }) => settingsApi.audit({ cursor: pageParam, actor, q: query }),
    placeholderData: (prev) => prev,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
  });
}

export function useRequestExport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.requestExport,
    onSuccess: () => qc.invalidateQueries({ queryKey: [...settingsKeys.all, "audit"] }),
  });
}

export function useBilling() {
  return useQuery({ queryKey: settingsKeys.billing(), queryFn: settingsApi.billing });
}

export function packFor(packs: CountryPack[] | undefined, code: string): CountryPack | undefined {
  return packs?.find((p) => p.code === code);
}
