import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockResponse, pickAdapter, request, type Page } from "@/lib/api/core";
import { rowsForView, summaryFixture } from "./fixtures";
import type { OperationsSummary, OperationsView, OperationsViewPreference, ShipmentRow } from "./types";

export type * from "./types";
export { searchRows } from "./logic";

export interface OperationsApi {
  summary(): Promise<OperationsSummary>;
  shipments(view: OperationsView): Promise<Page<ShipmentRow>>;
  preference(): Promise<OperationsViewPreference>;
  savePreference(pref: OperationsViewPreference): Promise<OperationsViewPreference>;
}

const http: OperationsApi = {
  summary: () => request("/operations/summary"),
  shipments: (view) => request("/shipments", { query: { view, limit: 25 } }),
  preference: () => request("/me/view-preferences/operations"),
  savePreference: (pref) => request("/me/view-preferences/operations", { method: "PUT", body: pref }),
};

const PREF_KEY = "eximflow:view-pref:operations";
export const DEFAULT_OPERATIONS_PREFERENCE: OperationsViewPreference = { layout: "list" };

function readPref(): OperationsViewPreference {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(PREF_KEY);
    return raw ? { ...DEFAULT_OPERATIONS_PREFERENCE, ...(JSON.parse(raw) as Partial<OperationsViewPreference>) } : DEFAULT_OPERATIONS_PREFERENCE;
  } catch {
    return DEFAULT_OPERATIONS_PREFERENCE;
  }
}

const mock: OperationsApi = {
  summary: () => mockResponse(summaryFixture()),
  shipments: (view) => mockResponse({ items: rowsForView(view), next_cursor: null }),
  preference: () => mockResponse(readPref()),
  savePreference: (pref) => {
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(pref));
    } catch {
      // storage unavailable: keep it for this session only
    }
    return mockResponse(pref);
  },
};

export const operationsApi = pickAdapter({ mock, http });

export const operationsKeys = {
  all: ["operations"] as const,
  summary: () => [...operationsKeys.all, "summary"] as const,
  shipments: (view: OperationsView) => [...operationsKeys.all, "shipments", view] as const,
  preference: () => ["me", "view-preferences", "operations"] as const,
};

export function useOperationsSummary() {
  return useQuery({ queryKey: operationsKeys.summary(), queryFn: operationsApi.summary });
}

export function useOperationsShipments(view: OperationsView) {
  return useQuery({ queryKey: operationsKeys.shipments(view), queryFn: () => operationsApi.shipments(view), placeholderData: (prev) => prev });
}

export function useOperationsPreference() {
  return useQuery({ queryKey: operationsKeys.preference(), queryFn: operationsApi.preference, staleTime: Infinity });
}

export function useSaveOperationsPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: operationsApi.savePreference,
    onMutate: (pref) => qc.setQueryData(operationsKeys.preference(), pref),
  });
}
