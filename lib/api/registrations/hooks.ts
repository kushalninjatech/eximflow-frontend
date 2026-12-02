"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { ALL } from "@/lib/api/setup/adapter";
import { mapListData, removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { RegistrationQuery } from "./api";
import { registrationsApi } from "./index";
import type { Registration, RegistrationCreate, RegistrationUpdate } from "./logic";

export const registrationKeys = {
  all: ["registrations"] as const,
  types: (country?: string | null) => opKey("list_registration_types", { query: { country: country ?? undefined } }),
  list: (query: RegistrationQuery = {}) => opKey("list_registrations", { query: { limit: ALL, ...query } }),
  detail: (id: string) => opKey("get_registration", { path: { registration_id: id } }),
};

/** The pack's registration types for a country (the workspace's home pack when omitted). Static per pack. */
export function useRegistrationTypes(country?: string | null) {
  return useQuery({ queryKey: registrationKeys.types(country), queryFn: () => registrationsApi().types(country), staleTime: Infinity });
}

export function useRegistrations(query: RegistrationQuery = {}) {
  return useQuery({ queryKey: registrationKeys.list(query), queryFn: () => registrationsApi().list({ limit: ALL, ...query }), select: (p) => p.items });
}

export function useRegistration(id: string | null | undefined) {
  return useQuery({ queryKey: registrationKeys.detail(id ?? ""), queryFn: () => registrationsApi().get(id!), enabled: !!id });
}

/** Registrations-types live under their own domain key, so both are refreshed after writes. */
const touched = () => [registrationKeys.all, ["registration-types"]];

export function useCreateRegistration() {
  return useSetupMutation({
    mutationFn: (body: RegistrationCreate, { idempotencyKey }) => registrationsApi().create(body, { idempotencyKey }),
    invalidate: touched,
  });
}

export function useUpdateRegistration() {
  return useSetupMutation({
    mutationFn: ({ registration, patch }: { registration: Registration; patch: RegistrationUpdate }) => registrationsApi().update(registration.id, patch, etagOf(registration)),
    optimistic: [
      {
        key: registrationKeys.all,
        update: (old, { registration, patch }) =>
          mapListData<Registration>(old, (items) => items.map((r) => (r.id === registration.id ? ({ ...r, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as Registration) : r))),
      },
    ],
    invalidate: touched,
  });
}

export function useArchiveRegistration() {
  return useSetupMutation({
    mutationFn: (registration: Registration) => registrationsApi().archive(registration.id, etagOf(registration)),
    optimistic: [{ key: registrationKeys.all, update: (old, r) => removeFrom<Registration>(old, r.id) }],
    invalidate: touched,
  });
}
