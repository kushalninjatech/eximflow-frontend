import { beforeEach, describe, expect, it } from "vitest";
import { etagFor } from "@/lib/api/core";
import { fixtureId, resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { otherSessions, policyErrors, regionLabel, securityMock as m, twoFactorImpact } from "@/lib/api/security";

beforeEach(() => resetSetupMocks());

describe("security", () => {
  it("explains the impact of requiring two-step sign-in", async () => {
    const p = await m.policy();
    expect(twoFactorImpact(p, true)).toBe("3 people will be asked to set up two-step sign-in next time they sign in.");
    expect(twoFactorImpact(p, false)).toBeNull();
    expect(regionLabel(p.data_region)).toBe("India (Mumbai)");
    expect(policyErrors({ allowed_sign_in: [], session_timeout_hours: 5 })).toEqual({ allowed_sign_in: "Keep at least one way to sign in.", session_timeout_hours: "Choose one of the listed session lengths." });
  });
  it("saves the policy with versions; owners and admins only", async () => {
    const p = await m.policy();
    const saved = await m.savePolicy({ require_two_factor: true, allowed_sign_in: ["google"], session_timeout_hours: 24 }, etagFor(p.version));
    expect(saved).toMatchObject({ require_two_factor: true, version: p.version + 1 });
    expect((await fails(m.savePolicy({ require_two_factor: false, allowed_sign_in: ["google"], session_timeout_hours: 24 }, etagFor(p.version)))).status).toBe(412);
    setMockActor({ role: "finance" });
    expect((await fails(m.savePolicy({ require_two_factor: false, allowed_sign_in: ["google"], session_timeout_hours: 24 }, etagFor(saved.version)))).status).toBe(403);
  });
  it("revokes other sessions, not this one", async () => {
    const s = await m.sessions();
    expect(otherSessions(s)).toHaveLength(2);
    await m.revokeSession(fixtureId(58, 3));
    expect((await m.sessions()).length).toBe(2);
    expect((await fails(m.revokeSession(fixtureId(58, 1)))).code).toBe("current_session");
  });
});
