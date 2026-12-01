import { useQuery } from "@tanstack/react-query";
import { pickAdapter, request, mockResponse } from "@/lib/api/core";

/** Sidebar badges. Served by `GET /v1/me` (nav_counts). */
export interface NavCounts {
  approvals: number;
  shipments: number;
  orders: number;
  inbox: number;
}

export interface MeApi {
  navCounts(): Promise<NavCounts>;
}

const http: MeApi = {
  navCounts: async () => (await request<{ nav_counts: NavCounts }>("/me")).nav_counts,
};

const mock: MeApi = {
  navCounts: () => mockResponse({ approvals: 5, shipments: 38, orders: 9, inbox: 14 }),
};

export const meApi = pickAdapter({ mock, http });

export const meKeys = { navCounts: ["me", "nav-counts"] as const };

export function useNavCounts() {
  return useQuery({ queryKey: meKeys.navCounts, queryFn: meApi.navCounts, staleTime: 30_000 });
}
