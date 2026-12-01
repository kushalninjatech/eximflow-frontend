import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { PaymentTerm, PaymentTermCreate, PaymentTermUpdate } from "./logic";

export type PaymentTermQuery = QueryOf<"/payment-terms">;
export type PaymentTermPage = Schema<"Page_PaymentTermRead_">;

/** Reusable structured payment terms (SET-10). Writes need `settings:manage` or `finance:write`. */
export interface PaymentTermsApi {
  list(query?: PaymentTermQuery): Promise<PaymentTermPage>;
  get(id: string): Promise<PaymentTerm>;
  create(body: PaymentTermCreate, opts?: { idempotencyKey?: string }): Promise<PaymentTerm>;
  update(id: string, body: PaymentTermUpdate, ifMatch: string): Promise<PaymentTerm>;
  archive(id: string, ifMatch: string): Promise<void>;
}
