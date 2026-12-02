import { describe, expect, it } from "vitest";
import { hasMockOp, type OperationId } from "@/lib/api/core";
import { OPERATIONS } from "@/lib/api/operations.gen";
import { keysForEvent } from "@/lib/api/stream";
import { registerSetupDomains } from "@/lib/api/setup";

// MSG-02 (lib/api/messages) and TPL-01/02 (lib/api/documents) are served by the domains that own them.
const MINE = ["ONB-", "SET-", "IMX-", "TLY-", "FX-01", "AI-08"];

describe("setup domains", () => {
  it("serve every operation tagged with our screens in mock mode", () => {
    registerSetupDomains();
    const ours = Object.entries(OPERATIONS)
      .filter(([, meta]) => (meta[3] as readonly string[]).some((s) => MINE.some((p) => s.startsWith(p))))
      .map(([id]) => id as OperationId);
    const missing = ours.filter((id) => !hasMockOp(id));
    // Owned elsewhere: /me and AI switches (F0 core).
    expect(missing.filter((id) => !["me", "list_ai_features", "set_ai_feature"].includes(id))).toEqual([]);
  });
  it("refetch our domains on live events", () => {
    registerSetupDomains();
    expect(keysForEvent({ id: "1", type: "registration.expired", payload: {} })).toContainEqual(["registrations"]);
    expect(keysForEvent({ id: "2", type: "workspace.export_ready", payload: {} })).toContainEqual(["workspace", "list_data_requests"]);
  });
});
