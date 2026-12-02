"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { Location, LocationInput, LocationKind } from "./api";
import { locationsApi } from "./index";

export const locationKeys = { all: ["locations"] as const, list: (q: { include_archived?: boolean; kind?: LocationKind } = {}) => ["locations", "list", q] as const };

export function useLocations(query: { include_archived?: boolean; kind?: LocationKind } = {}) {
  return useQuery({ queryKey: locationKeys.list(query), queryFn: () => locationsApi().list(query), select: (p) => p.items });
}

export function useCreateLocation() {
  return useSetupMutation({ mutationFn: (body: LocationInput, { idempotencyKey }) => locationsApi().create(body, { idempotencyKey }), invalidate: () => [locationKeys.all] });
}

export function useUpdateLocation() {
  return useSetupMutation({ mutationFn: ({ location, patch }: { location: Location; patch: Partial<LocationInput> }) => locationsApi().update(location.id, patch, etagOf(location)), invalidate: () => [locationKeys.all] });
}

export function useArchiveLocation() {
  return useSetupMutation({
    mutationFn: (l: Location) => locationsApi().archive(l.id, etagOf(l)),
    optimistic: [{ key: locationKeys.all, update: (old, l) => removeFrom<Location>(old, l.id) }],
    invalidate: () => [locationKeys.all],
  });
}
