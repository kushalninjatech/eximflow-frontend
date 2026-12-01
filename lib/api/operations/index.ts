import { useQuery } from "@tanstack/react-query";
import { mockResponse, pickAdapter, request, type Page } from "@/lib/api/core";
import { rowsForView, summaryFixture } from "./fixtures";
import type { OperationsSummary, OperationsView, ShipmentRow } from "./types";

export type * from "./types";

export interface OperationsApi {
  summary(): Promise<OperationsSummary>;
  shipments(view: OperationsView): Promise<Page<ShipmentRow>>;
}

const http: OperationsApi = {
  summary: () => request("/operations/summary"),
  shipments: (view) => request("/shipments", { query: { view, limit: 25 } }),
};

const mock: OperationsApi = {
  summary: () => mockResponse(summaryFixture()),
  shipments: (view) => mockResponse({ items: rowsForView(view), next_cursor: null }),
};

export const operationsApi = pickAdapter({ mock, http });

export const operationsKeys = {
  all: ["operations"] as const,
  summary: () => [...operationsKeys.all, "summary"] as const,
  shipments: (view: OperationsView) => [...operationsKeys.all, "shipments", view] as const,
};

export function useOperationsSummary() {
  return useQuery({ queryKey: operationsKeys.summary(), queryFn: operationsApi.summary });
}

export function useOperationsShipments(view: OperationsView) {
  return useQuery({ queryKey: operationsKeys.shipments(view), queryFn: () => operationsApi.shipments(view), placeholderData: (prev) => prev });
}
