import { DAY, fromNow, HOUR, MIN } from "@/lib/api/core/mock";
import { act, audit, checkIfMatch, fixtureId, invalidField, mockTable, onMockReset, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { SecurityApi, SecurityPolicy, SessionInfo } from "./api";
import { policyErrors } from "./logic";

const policyFixture = (): SecurityPolicy => ({ require_two_factor: false, allowed_sign_in: ["password", "google", "microsoft"], session_timeout_hours: 72, data_region: "in-west-1", members_without_two_factor: 3, version: 2 });
let policy = policyFixture();
onMockReset(() => {
  policy = policyFixture();
});

const sessionsTable = mockTable<SessionInfo>(
  () => [
    { id: fixtureId(58, 1), device: "MacBook Pro", browser: "Chrome 142", location: "Mumbai, India", ip_masked: "103.21.•••.•••", last_active_at: fromNow(-1 * MIN), current: true },
    { id: fixtureId(58, 2), device: "iPhone 16", browser: "EximFlow app", location: "Mumbai, India", ip_masked: "49.36.•••.•••", last_active_at: fromNow(-3 * HOUR), current: false },
    { id: fixtureId(58, 3), device: "Windows PC", browser: "Edge 141", location: "Dubai, UAE", ip_masked: "94.200.•••.•••", last_active_at: fromNow(-6 * DAY), current: false },
  ],
  "Session",
);

export const securityMock: SecurityApi = {
  policy: () => respond(policy),
  savePolicy: (body, ifMatch) =>
    act(() => {
      requirePermission("tenant:manage");
      checkIfMatch(policy.version, ifMatch);
      const e = policyErrors(body);
      const [f] = Object.keys(e);
      if (f) throw invalidField(f, e[f]);
      const before = policy;
      policy = { ...policy, ...body, version: policy.version + 1 };
      audit({ subject_type: "tenant", subject_id: null, action: "update", summary: body.require_two_factor && !before.require_two_factor ? "Two-step sign-in is now required" : "Security settings updated" });
      return policy;
    }),
  sessions: () => respond(sessionsTable.all()),
  revokeSession: (id) =>
    act(() => {
      const s = sessionsTable.find(id);
      if (s.current) throw problem(409, "That's this device. Sign out instead.", { code: "current_session" });
      sessionsTable.remove(id);
    }),
};
