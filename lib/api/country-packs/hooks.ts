"use client";

import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useSetupMutation } from "@/lib/api/setup/query";
import { countryPacksApi } from "./index";
import { toggledCodes, type CountryPackList } from "./logic";

/** Same keys as F0 core's `useCountryPacks` (lib/api/me), so a toggle here refreshes the shell too. */
export const countryPackKeys = {
  all: ["country-packs"] as const,
  list: () => opKey("list_country_packs"),
  detail: (code: string) => opKey("get_country_pack", { path: { code } }),
};

export function usePackList() {
  return useQuery({ queryKey: countryPackKeys.list(), queryFn: () => countryPacksApi().list(), staleTime: 30 * 60_000 });
}

export function usePackDetail(code: string | null | undefined) {
  return useQuery({ queryKey: countryPackKeys.detail(code ?? ""), queryFn: () => countryPacksApi().get(code!), enabled: !!code, staleTime: 30 * 60_000 });
}

/** Switch one destination pack on or off (optimistic). */
export function useTogglePack() {
  return useSetupMutation({
    mutationFn: ({ list, code, on }: { list: CountryPackList; code: string; on: boolean }) => countryPacksApi().setEnabled(toggledCodes(list, code, on)),
    optimistic: [
      {
        key: countryPackKeys.list(),
        update: (old, { code, on }) => {
          if (!old) return old;
          const l = old as CountryPackList;
          const enabled = on ? [...new Set([...l.enabled, code])] : l.enabled.filter((c) => c !== code);
          return { ...l, enabled, items: l.items.map((i) => (i.code === code ? { ...i, enabled: on } : i)) };
        },
      },
    ],
    invalidate: () => [countryPackKeys.all, ["registration-types"], ["workspace"]],
  });
}
