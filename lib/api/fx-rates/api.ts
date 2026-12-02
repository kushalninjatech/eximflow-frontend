import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { FxRate, FxRateCreate, FxRateUpdate } from "./logic";

export type FxRateQuery = QueryOf<"/fx-rates">;
export type FxRatePage = Schema<"Page_FxRateRead_">;

/** Exchange rates (FX-01). Writes need `finance:write`; a rate that priced a payment match can't change. */
export interface FxRatesApi {
  list(query?: FxRateQuery): Promise<FxRatePage>;
  /** Record (or correct) the rate for a pair, day and source. */
  record(body: FxRateCreate): Promise<FxRate>;
  update(id: string, body: FxRateUpdate, ifMatch: string): Promise<FxRate>;
  archive(id: string, ifMatch: string): Promise<FxRate>;
}
