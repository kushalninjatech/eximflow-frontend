import type { QueryOf, Schema } from "@/lib/api/core/typed";

export type AuditQuery = QueryOf<"/audit">;
export type AuditPage = Schema<"Page_AuditEntryRead_">;

/** `GET /audit`: the workspace-wide log needs `audit:read`; with a subject, whoever may read the record. */
export interface AuditApi {
  list(query?: AuditQuery): Promise<AuditPage>;
}
