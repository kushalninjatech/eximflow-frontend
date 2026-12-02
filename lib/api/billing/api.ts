/**
 * Billing and plan (SET-16). API_PLAN §2: `GET /billing` · `GET /billing/invoices` — "new (billing provider not
 * chosen)", not in openapi.json. Shapes are ours until then; the http adapter is marked `// MOCK:`.
 */
export interface Money {
  amount: string;
  currency: string;
}

export interface BillingOverview {
  plan: { code: "starter" | "growth" | "scale"; name: string; price: Money; interval: "month" | "year" };
  status: "trialing" | "active" | "past_due" | "cancelled";
  trial_ends_at: string | null;
  renews_at: string | null;
  seats: { used: number; included: number; price_per_extra: Money };
  usage: { shipments_used: number; shipments_included: number; ai_runs_used: number; ai_runs_included: number; period_start: string; period_end: string };
  payment_method: { brand: string; last4: string; expires: string } | null;
  billing_email: string;
}

export interface BillingInvoice {
  id: string;
  number: string;
  issued_at: string;
  period: string;
  amount: Money;
  status: "paid" | "open" | "void";
  pdf_url: string | null;
}

export interface BillingApi {
  overview(): Promise<BillingOverview>;
  invoices(query?: { cursor?: string | null }): Promise<{ items: BillingInvoice[]; next_cursor: string | null }>;
}
