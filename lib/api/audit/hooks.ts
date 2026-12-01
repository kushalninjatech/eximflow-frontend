"use client";

import { opKey } from "@/lib/api/core/ops";
import { useCursorList } from "@/lib/api/core/pagination";
import type { AuditPage, AuditQuery } from "./api";
import { auditApi } from "./index";
import type { AuditEntry } from "./logic";

export const auditKeys = {
  all: ["audit"] as const,
  list: (query: AuditQuery = {}) => [...opKey("audit_log", { query }), "infinite"] as const,
};

/** SET-14: the workspace log (or one record's / one person's), newest first, 50 a page. */
export function useAuditLog(query: AuditQuery = {}) {
  return useCursorList<AuditEntry, AuditPage>({ queryKey: auditKeys.list(query), fetchPage: (cursor) => auditApi().list({ ...query, cursor, limit: 50 }) });
}
