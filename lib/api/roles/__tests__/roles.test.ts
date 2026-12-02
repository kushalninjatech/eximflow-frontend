import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { ALL_PERMISSIONS, PERMISSION_GROUPS, canSeeCosts, missingPermissionText, roleCan, rolesMock as m, rolesWith } from "@/lib/api/roles";

beforeEach(() => resetSetupMocks());

describe("role matrix", () => {
  it("matches the backend's grants", () => {
    expect(roleCan("admin", "settings:manage")).toBe(true);
    expect(roleCan("admin", "bank:reveal")).toBe(false);
    expect(roleCan("purchasing", "bank:write")).toBe(true);
    expect(roleCan("viewer", "trade:write")).toBe(false);
    expect(rolesWith("workspace:data")).toEqual(["owner"]);
    expect(canSeeCosts(["trade:read"])).toBe(false);
    expect(missingPermissionText("audit:read")).toMatch(/Read the audit log/);
  });
  it("groups every permission exactly once", () => {
    const grouped = PERMISSION_GROUPS.flatMap((g) => g.permissions);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });
});

describe("roles mock adapter", () => {
  it("lists fixed roles with member counts", async () => {
    const roles = await m.list();
    expect(roles.map((r) => r.role)).toEqual(["owner", "admin", "sales", "operations", "purchasing", "finance", "viewer"]);
    expect(roles.find((r) => r.role === "finance")).toMatchObject({ member_count: 2, sees_full_bank_details: true });
  });
  it("manages custom roles with names, versions and owner-only data rights", async () => {
    const r = await m.createCustomRole({ label: "Customs desk", description: "Filing", based_on: "operations", permissions: ["trade:read"], hidden_fields: ["costs"] });
    expect((await fails(m.createCustomRole({ label: "customs DESK", description: "", based_on: "sales", permissions: [], hidden_fields: [] }))).code).toBe("role_name_taken");
    expect((await fails(m.createCustomRole({ label: "Admin", description: "", based_on: "sales", permissions: [], hidden_fields: [] }))).code).toBe("role_name_taken");
    expect((await fails(m.createCustomRole({ label: "X", description: "", based_on: "sales", permissions: ["workspace:data"], hidden_fields: [] }))).status).toBe(422);
    const u = await m.updateCustomRole(r.id, { hidden_fields: ["costs", "margins"] }, etagOf(r));
    expect(u.version).toBe(2);
    expect((await fails(m.updateCustomRole(r.id, { label: "Y" }, etagOf(r)))).status).toBe(412);
    await m.archiveCustomRole(u.id, etagOf(u));
    expect((await m.customRoles()).map((x) => x.label)).toEqual(["Documentation desk"]);
    setMockActor({ role: "finance" });
    expect((await fails(m.createCustomRole({ label: "Z", description: "", based_on: "sales", permissions: [], hidden_fields: [] }))).status).toBe(403);
  });
});
