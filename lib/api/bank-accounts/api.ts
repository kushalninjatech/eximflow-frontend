import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { BankAccount, BankAccountCreate, BankAccountUpdate } from "./logic";

export type BankAccountQuery = QueryOf<"/bank-accounts">;
export type BankAccountPage = Schema<"Page_CompanyBankAccountRead_">;

/** Company bank accounts (SET-04, ONB-02). Writes need `finance:write`; full numbers need `bank:reveal`. */
export interface BankAccountsApi {
  list(query?: BankAccountQuery): Promise<BankAccountPage>;
  get(id: string): Promise<BankAccount>;
  create(body: BankAccountCreate, opts?: { idempotencyKey?: string }): Promise<BankAccount>;
  /** `ifMatch` = `etagOf(account)`; 412 when someone saved first. */
  update(id: string, body: BankAccountUpdate, ifMatch: string): Promise<BankAccount>;
  archive(id: string, ifMatch: string): Promise<void>;
}
