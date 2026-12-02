"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { CustomRole, CustomRoleInput } from "./api";
import { rolesApi } from "./index";

export const roleKeys = {
  all: ["roles"] as const,
  list: () => opKey("list_roles"),
  custom: () => ["roles", "custom"] as const,
};

export function useRoles() {
  return useQuery({ queryKey: roleKeys.list(), queryFn: () => rolesApi().list(), staleTime: 5 * 60_000 });
}

/** Custom roles (P1). In http mode the endpoint doesn't exist yet, so this is off unless asked for. */
export function useCustomRoles(options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: roleKeys.custom(), queryFn: () => rolesApi().customRoles(), enabled: options.enabled ?? true });
}

export function useCreateCustomRole() {
  return useSetupMutation({ mutationFn: (body: CustomRoleInput) => rolesApi().createCustomRole(body), invalidate: () => [roleKeys.all] });
}

export function useUpdateCustomRole() {
  return useSetupMutation({ mutationFn: ({ role, patch }: { role: CustomRole; patch: Partial<CustomRoleInput> }) => rolesApi().updateCustomRole(role.id, patch, etagOf(role)), invalidate: () => [roleKeys.all] });
}

export function useArchiveCustomRole() {
  return useSetupMutation({
    mutationFn: (role: CustomRole) => rolesApi().archiveCustomRole(role.id, etagOf(role)),
    optimistic: [{ key: roleKeys.custom(), update: (old, r) => removeFrom<CustomRole>(old, r.id) }],
    invalidate: () => [roleKeys.all],
  });
}
