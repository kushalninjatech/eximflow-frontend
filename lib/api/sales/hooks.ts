"use client";

/** SAL-01 hooks: the pipeline heads plus the three stage boards that fill its columns. */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useEnquiryBoard } from "@/lib/api/enquiries/hooks";
import { useQuotationBoard } from "@/lib/api/quotations/hooks";
import { useSalesOrderBoard } from "@/lib/api/sales-orders/hooks";
import { pipelineApi } from "./pipeline";
import type { PipelineQuery } from "./types";

export const pipelineKeys = { get: (q: PipelineQuery = {}) => opKey("get_sales_pipeline", { query: q }) };

export function usePipeline(query: PipelineQuery = {}) {
  return useQuery({ queryKey: pipelineKeys.get(query), queryFn: () => pipelineApi.get(query), placeholderData: keepPreviousData });
}

/** Cards for the SAL-01 board: enquiries, quotations and orders grouped by stage. */
export function usePipelineBoards(query: { customer_id?: string | null; q?: string | null; include_closed?: boolean } = {}) {
  const open = query.include_closed ? undefined : { requirement: ["new", "analysing", "quoted"] as const, quotation: ["draft", "sent"] as const, sales_order: ["draft", "pi_issued", "confirmed", "partially_shipped", "shipped"] as const };
  const base = { customer_id: query.customer_id, q: query.q, group_by: "stage" as const, show_empty: true };
  const enquiries = useEnquiryBoard({ ...base, status: open ? [...open.requirement] : undefined });
  const quotations = useQuotationBoard({ ...base, status: open ? [...open.quotation] : undefined });
  const orders = useSalesOrderBoard({ ...base, status: open ? [...open.sales_order] : undefined });
  return { enquiries, quotations, orders, isLoading: enquiries.isLoading || quotations.isLoading || orders.isLoading };
}
