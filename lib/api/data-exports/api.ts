import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { ExportCreate, ExportJob, ExportResourceInfo } from "./logic";

export type ExportQuery = QueryOf<"/exports">;
export type ExportPage = Schema<"Page_ExportRead_">;

/** Exports (IMX-01, IMX-03). Each resource needs its own read permission (parties: master:read…). */
export interface ExportsApi {
  list(query?: ExportQuery): Promise<ExportPage>;
  get(id: string): Promise<ExportJob>;
  resources(): Promise<ExportResourceInfo[]>;
  create(body: ExportCreate): Promise<ExportJob>;
}
