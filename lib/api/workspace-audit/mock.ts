import { defineMockOp, hasMockOp } from "@/lib/api/core/ops";
import { mockAuditRows, pageOf, requirePermission, respond, seedMockAudit } from "@/lib/api/setup/mock-kit";
import type { AuditApi } from "./api";
import { auditFixtures } from "./fixtures";

seedMockAudit(auditFixtures);

export const auditMock: AuditApi = {
  async list(query = {}) {
    if (!query.subject_id) requirePermission("audit:read");
    const rows = mockAuditRows()
      .filter((e) => !query.subject_type || e.subject_type === query.subject_type)
      .filter((e) => !query.subject_id || e.subject_id === query.subject_id)
      .filter((e) => !query.actor_id || e.actor_id === query.actor_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return respond(pageOf(rows, query.cursor, query.limit ?? 50));
  },
};

/** Serves `audit_log` unless F0 patterns' History (W-06) registered its own. */
export function registerAuditMockOps(): void {
  if (!hasMockOp("audit_log")) defineMockOp("audit_log", ({ query }) => auditMock.list(query));
}
registerAuditMockOps();
