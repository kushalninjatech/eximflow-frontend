import { act, audit, checkIfMatch, checkIncludeArchived, hasDependents, invalidField, mockTable, mockUuid, nowIso, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { Location, LocationsApi } from "./api";
import { LOCATION_USAGE, locationFixtures } from "./fixtures";
import { validateLocationForm } from "./logic";

export const locationsTable = mockTable(locationFixtures, "Location");

function check(v: Parameters<typeof validateLocationForm>[0]) {
  const e = validateLocationForm(v);
  const [f] = Object.keys(e);
  if (f) throw invalidField(f, e[f]);
}

function setRegisteredOffice(id: string) {
  locationsTable.update((l) => l.id !== id && l.is_registered_office, (l) => ({ ...l, is_registered_office: false }));
}

export const locationsMock: LocationsApi = {
  async list(query = {}) {
    checkIncludeArchived(query.include_archived);
    const rows = locationsTable
      .all()
      .filter((l) => query.include_archived || !l.archived_at)
      .filter((l) => !query.kind || l.kind === query.kind)
      .sort((a, b) => Number(b.is_registered_office) - Number(a.is_registered_office) || a.name.localeCompare(b.name));
    return respond(pageOf(rows));
  },
  create: (body) =>
    act(() => {
      requirePermission("settings:manage");
      const input = { ...body, address: { ...body.address, country: body.address.country.toUpperCase() }, default_port: body.default_port?.toUpperCase() ?? null };
      check(input);
      const now = nowIso();
      const row: Location = { id: mockUuid(), tax_id_type: null, tax_id: null, is_registered_office: false, ...input, archived_at: null, created_at: now, updated_at: now, version: 1 };
      if (row.is_registered_office) setRegisteredOffice(row.id);
      locationsTable.insert(row);
      audit({ subject_type: "location", subject_id: row.id, action: "create", summary: `Added ${row.name}` });
      return row;
    }),
  update: (id, body, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const l = locationsTable.find(id);
      checkIfMatch(l.version, ifMatch);
      if (l.archived_at) throw problem(409, "This record is archived. Restore it first.", { code: "subject_archived" });
      const next: Location = { ...l, ...body, version: l.version + 1, updated_at: nowIso() };
      check(next);
      if (l.is_registered_office && body.is_registered_office === false) throw invalidField("is_registered_office", "Choose another registered office first.");
      if (body.is_registered_office) setRegisteredOffice(id);
      locationsTable.put(next);
      audit({ subject_type: "location", subject_id: id, action: "update", summary: `Updated ${next.name}` });
      return next;
    }),
  archive: (id, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const l = locationsTable.find(id);
      checkIfMatch(l.version, ifMatch);
      if (l.is_registered_office) throw problem(409, "The registered office can't be archived. Choose another registered office first.", { code: "registered_office" });
      const refs = LOCATION_USAGE[id] ?? [];
      if (refs.length) throw hasDependents(`${refs.length} open shipments ship from ${l.name}.`, [{ subject_type: "shipment", label: "Open shipments", count: refs.length, refs }]);
      locationsTable.put({ ...l, archived_at: nowIso(), version: l.version + 1 });
      audit({ subject_type: "location", subject_id: id, action: "delete", summary: `Archived ${l.name}` });
    }),
};
