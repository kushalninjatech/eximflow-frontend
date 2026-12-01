import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { ColumnChoice, ImportKind, ImportRecord, ImportRow, ImportTemplate } from "./logic";

export type ImportQuery = QueryOf<"/imports">;
export type ImportPage = Schema<"Page_ImportRead_">;
export type ImportRowQuery = QueryOf<"/imports/{import_id}/rows">;
export type ImportRowPage = Schema<"Page_ImportRowRead_">;

/** Imports (IMX-01, IMX-02, ONB-04). Writes need `master:write`. Nothing is created until `confirm`. */
export interface ImportsApi {
  list(query?: ImportQuery): Promise<ImportPage>;
  get(id: string): Promise<ImportRecord>;
  template(kind: ImportKind): Promise<ImportTemplate>;
  /** URL of the downloadable template (CSV or XLSX), for a plain link. */
  templateUrl(kind: ImportKind, format: "csv" | "xlsx"): string;
  upload(file: Blob & { name?: string }, kind: ImportKind): Promise<ImportRecord>;
  confirmMapping(id: string, columns: ColumnChoice[]): Promise<ImportRecord>;
  rows(id: string, query?: ImportRowQuery): Promise<ImportRowPage>;
  /** A person's fix for some fields of one row (`If-Match` = the row's version). */
  updateRow(id: string, rowNumber: number, values: Record<string, string | null>, ifMatch: string): Promise<ImportRow>;
  /** Create the valid rows' records. Repeating it creates nothing. */
  confirm(id: string): Promise<ImportRecord>;
}
