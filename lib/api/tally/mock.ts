import { act, audit, checkIfMatch, invalidField, mockTable, nowIso, onMockReset, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { TallyApi, TallyMappings } from "./api";
import { mappingsFixture, statusFixture, syncLogFixtures } from "./fixtures";
import { canRetry, mappingErrors } from "./logic";

let status = statusFixture();
let mappings = mappingsFixture();
onMockReset(() => {
  status = statusFixture();
  mappings = mappingsFixture();
});
export const syncLogTable = mockTable(syncLogFixtures, "Sync entry");

function recount() {
  const rows = syncLogTable.all();
  status = { ...status, pending: rows.filter((r) => r.status === "pending" || r.status === "retrying").length, failed: rows.filter((r) => r.status === "failed").length };
  return status;
}

export const tallyMock: TallyApi = {
  status: () => respond(recount()),
  mappings: () => respond(mappings),
  saveMappings: (body, ifMatch) =>
    act(() => {
      requirePermission("integrations:manage");
      checkIfMatch(mappings.version, ifMatch);
      const e = mappingErrors(body);
      const [f] = Object.keys(e);
      if (f) throw invalidField(f, e[f]);
      mappings = { ...body, single_party_ledger: body.party_ledgers === "single" ? body.single_party_ledger : null, version: mappings.version + 1 } as TallyMappings;
      audit({ subject_type: "integration", subject_id: null, action: "update", summary: "Tally voucher mapping updated" });
      return mappings;
    }),
  async syncLog(query = {}) {
    const rows = syncLogTable
      .all()
      .filter((r) => !query.status || r.status === query.status)
      .sort((a, b) => b.at.localeCompare(a.at));
    return respond(pageOf(rows, query.cursor, query.limit));
  },
  retry: (id) =>
    act(() => {
      requirePermission("integrations:manage");
      const row = syncLogTable.find(id);
      if (!canRetry(row)) throw problem(409, "Only failed entries can be retried.", { code: "not_failed" });
      const next = { ...row, status: "retrying" as const, attempts: 0, at: nowIso() };
      syncLogTable.put(next);
      recount();
      return next;
    }),
  syncNow: () =>
    act(() => {
      requirePermission("integrations:manage");
      if (status.bridge.status !== "online") throw problem(409, "The Tally bridge is offline. Start it on the accounts PC, then sync.", { code: "bridge_offline" });
      let n = 0;
      syncLogTable.update(
        (r) => r.status === "pending" || r.status === "retrying",
        (r) => ({ ...r, status: "synced", attempts: r.attempts + 1, at: nowIso(), tally_voucher_number: String(1300 + ++n) }),
      );
      status = { ...status, last_sync_at: nowIso(), synced_today: status.synced_today + n };
      audit({ subject_type: "integration", subject_id: null, action: "update", summary: `Synced ${n} records to Tally` });
      return recount();
    }),
  createBridgeKey: () =>
    act(() => {
      requirePermission("integrations:manage");
      const key = `tly_${Array.from({ length: 24 }, (_, i) => "abcdefghjkmnpqrstuvwxyz23456789"[(i * 7 + Date.now()) % 31]).join("")}`;
      audit({ subject_type: "integration", subject_id: null, action: "create", summary: "Created a Tally bridge pairing key" });
      return { key, expires_at: new Date(Date.now() + 30 * 60_000).toISOString() };
    }),
};

/** Test/demo hook: take the bridge offline (or back). */
export function setMockBridgeOnline(online: boolean): void {
  status = { ...status, bridge: { ...status.bridge, status: online ? "online" : "offline", last_seen_at: online ? nowIso() : new Date(Date.now() - 3 * 3_600_000).toISOString() } };
}
