import { beforeEach, describe, expect, it } from "vitest";
import { etagFor } from "@/lib/api/core";
import { fixtureId, resetSetupMocks } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { bridgeState, bridgeTone, failureGroups, mappingErrors, sortLog, tallyMock as m } from "@/lib/api/tally";
import { setMockBridgeOnline } from "@/lib/api/tally/mock";

beforeEach(() => resetSetupMocks());

describe("tally logic", () => {
  it("derives bridge health", async () => {
    const s = await m.status();
    expect(bridgeState(s)).toBe("online");
    expect(bridgeTone("online", s.failed)).toBe("warn");
    expect(bridgeState({ bridge: { ...s.bridge, last_seen_at: new Date(Date.now() - 11 * 60_000).toISOString() } })).toBe("offline");
    expect(bridgeState({ bridge: { ...s.bridge, last_seen_at: null } })).toBe("never_connected");
  });
  it("groups failures and sorts the log", async () => {
    const log = (await m.syncLog()).items;
    expect(failureGroups(log)).toEqual([{ message: "Ledger 'Hanseatic Chemie GmbH' doesn't exist in Tally.", count: 2, ids: [fixtureId(51, 3), fixtureId(51, 4)] }]);
    expect(sortLog(log).slice(0, 2).map((e) => e.status)).toEqual(["failed", "failed"]);
  });
  it("checks mapping names", async () => {
    const { version: _v, ...mp } = await m.mappings();
    expect(mappingErrors({ ...mp, ledgers: { ...mp.ledgers, freight: " " }, party_ledgers: "single", single_party_ledger: "Sundry <Debtors>" })).toEqual({ "ledgers.freight": "Enter the name exactly as it is in Tally.", single_party_ledger: "Tally names can't contain < > \" or \\." });
  });
});

describe("tally mock adapter", () => {
  it("saves mappings with versions", async () => {
    const cur = await m.mappings();
    const { version: _v, ...body } = cur;
    const saved = await m.saveMappings({ ...body, cost_centre: null }, etagFor(cur.version));
    expect(saved.version).toBe(cur.version + 1);
    expect((await fails(m.saveMappings(body, etagFor(cur.version)))).status).toBe(412);
  });
  it("retries failures and syncs pending work", async () => {
    expect((await m.status())).toMatchObject({ pending: 3, failed: 2 });
    await m.retry(fixtureId(51, 3));
    expect((await fails(m.retry(fixtureId(51, 1)))).code).toBe("not_failed");
    const s = await m.syncNow();
    expect(s).toMatchObject({ pending: 0, failed: 1, synced_today: 15 });
    setMockBridgeOnline(false);
    expect((await fails(m.syncNow())).code).toBe("bridge_offline");
    expect((await m.createBridgeKey()).key).toMatch(/^tly_[a-z2-9]{24}$/);
  });
});
