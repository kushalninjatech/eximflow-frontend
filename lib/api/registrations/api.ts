import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { Registration, RegistrationCreate, RegistrationTypes, RegistrationUpdate } from "./logic";

export type RegistrationQuery = QueryOf<"/registrations">;
export type RegistrationPage = Schema<"Page_RegistrationRead_">;

/** Company registrations (SET-03, ONB-01). Writes need `settings:manage`. */
export interface RegistrationsApi {
  types(country?: string | null): Promise<RegistrationTypes>;
  list(query?: RegistrationQuery): Promise<RegistrationPage>;
  get(id: string): Promise<Registration>;
  create(body: RegistrationCreate, opts?: { idempotencyKey?: string }): Promise<Registration>;
  update(id: string, body: RegistrationUpdate, ifMatch: string): Promise<Registration>;
  archive(id: string, ifMatch: string): Promise<void>;
}
