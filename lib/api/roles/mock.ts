import { defineMockOp } from "@/lib/api/core/ops";
import { DAY, fromNow } from "@/lib/api/core/mock";
import { membersTable } from "@/lib/api/members/mock";
import { act, audit, checkIfMatch, fixtureId, invalidField, mockTable, mockUuid, nowIso, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { CustomRole, RoleInfo, RolesApi } from "./api";
import { ALL_PERMISSIONS, PERMISSION_LABELS, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_ORDER, permissionsFor } from "./logic";

function customFixtures(): CustomRole[] {
  return [
    {
      id: fixtureId(6, 1),
      label: "Documentation desk",
      description: "Prepares and finalises shipping documents; never sees supplier costs or margins.",
      based_on: "operations",
      permissions: ["tenant:read", "master:read", "trade:read", "documents:write", "documents:finalize"],
      hidden_fields: ["costs", "margins", "supplier_identity"],
      member_count: 0,
      archived_at: null,
      created_at: fromNow(-30 * DAY),
      updated_at: fromNow(-30 * DAY),
      version: 1,
    },
  ];
}

export const customRolesTable = mockTable(customFixtures, "Role");

function roleInfos(): RoleInfo[] {
  const members = membersTable.all().filter((m) => m.status !== "disabled");
  return ROLE_ORDER.map((role) => {
    const perms = permissionsFor(role);
    return {
      role,
      kind: "fixed",
      label: ROLE_LABELS[role],
      description: ROLE_DESCRIPTIONS[role],
      member_count: members.filter((m) => m.role === role).length,
      permissions: ALL_PERMISSIONS.filter((p) => perms.has(p)).map((key) => ({ key, label: PERMISSION_LABELS[key] })),
      sees_full_bank_details: perms.has("bank:reveal"),
    };
  });
}

function checkInput(body: { label?: string; permissions?: string[] }) {
  if (body.label !== undefined && !body.label.trim()) throw invalidField("label", "Give the role a name.");
  if (body.label && (Object.values(ROLE_LABELS).some((l) => l.toLowerCase() === body.label!.trim().toLowerCase()) || customRolesTable.all().some((r) => !r.archived_at && r.label.toLowerCase() === body.label!.trim().toLowerCase()))) {
    throw problem(409, "A role with this name already exists.", { code: "role_name_taken" });
  }
  if (body.permissions?.includes("workspace:data")) throw invalidField("permissions", "Exporting or deleting the workspace stays with the owner.");
}

export const rolesMock: RolesApi = {
  list: () => respond(roleInfos()),
  customRoles: () => respond(customRolesTable.all().filter((r) => !r.archived_at)),
  createCustomRole: (body) =>
    act(() => {
      requirePermission("members:manage");
      checkInput(body);
      const now = nowIso();
      const row: CustomRole = { id: mockUuid(), ...body, label: body.label.trim(), member_count: 0, archived_at: null, created_at: now, updated_at: now, version: 1 };
      customRolesTable.insert(row);
      audit({ subject_type: "role", subject_id: row.id, action: "create", summary: `Added role ${row.label}` });
      return row;
    }),
  updateCustomRole: (id, body, ifMatch) =>
    act(() => {
      requirePermission("members:manage");
      const row = customRolesTable.find(id);
      checkIfMatch(row.version, ifMatch);
      checkInput({ ...body, label: body.label && body.label.trim().toLowerCase() === row.label.toLowerCase() ? undefined : body.label });
      const next = { ...row, ...body, version: row.version + 1, updated_at: nowIso() };
      customRolesTable.put(next);
      audit({ subject_type: "role", subject_id: id, action: "update", summary: `Changed role ${next.label}` });
      return next;
    }),
  archiveCustomRole: (id, ifMatch) =>
    act(() => {
      requirePermission("members:manage");
      const row = customRolesTable.find(id);
      checkIfMatch(row.version, ifMatch);
      if (row.member_count > 0) {
        throw problem(409, `${row.member_count} people still have this role. Give them another role first.`, { code: "has_dependents", details: { dependents: [{ subject_type: "membership", label: "People with this role", count: row.member_count, refs: [] }] } });
      }
      customRolesTable.put({ ...row, archived_at: nowIso(), version: row.version + 1 });
      audit({ subject_type: "role", subject_id: id, action: "delete", summary: `Archived role ${row.label}` });
    }),
};

export function registerRolesMockOps(): void {
  defineMockOp("list_roles", () => rolesMock.list());
}
registerRolesMockOps();
