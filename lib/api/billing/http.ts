import { request } from "@/lib/api/core/http";
import type { BillingApi, BillingInvoice, BillingOverview } from "./api";

export const billingHttp: BillingApi = {
  // MOCK: GET /billing not in openapi.json (API_PLAN §2: billing provider not chosen)
  overview: () => request<BillingOverview>("/billing"),
  // MOCK: GET /billing/invoices not in openapi.json
  invoices: (query) => request<{ items: BillingInvoice[]; next_cursor: string | null }>("/billing/invoices", { query }),
};
