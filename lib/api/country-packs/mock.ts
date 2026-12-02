/**
 * Mock country packs. Seeds come from F0 core's pack fixtures (`lib/api/me/packs-fixtures.ts`) so the shell and
 * SET-11 describe the same packs; this adds effective-dated parameters and the backend's enable rules
 * (`codes` body, home pack refused, unknown pack refused) and serves the operations for both.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { MOCK_ENABLED_PACKS, MOCK_HOME_PACK, mockPackDetails } from "@/lib/api/me/packs-fixtures";
import { act, audit, invalidField, onMockReset, requirePermission, respond, todayIso } from "@/lib/api/setup/mock-kit";
import type { CountryPacksApi } from "./api";
import { KNOWN_PACKS, PACK_PARAMETERS } from "./fixtures";
import { valueOn, type CountryPackDetail, type CountryPackList } from "./logic";

let enabled = [...MOCK_ENABLED_PACKS];
onMockReset(() => {
  enabled = [...MOCK_ENABLED_PACKS];
});

function details(): CountryPackDetail[] {
  const today = todayIso();
  return mockPackDetails(enabled, MOCK_HOME_PACK).map((d) => {
    const raw = PACK_PARAMETERS[d.code] ?? [];
    const params = raw.map((p) => ({ ...p, current: valueOn(raw, p.key, today) === p }));
    return { ...d, parameters: params.filter((x) => x.current).length, parameters_list: params };
  });
}

function list(): CountryPackList {
  return {
    home: MOCK_HOME_PACK,
    enabled: [...enabled],
    items: details().map((d) => ({ code: d.code, name: d.name, default_currency: d.default_currency, home: d.home, enabled: d.enabled, realises_proceeds: d.realises_proceeds, incentive_programmes: d.incentive_programmes, parameters: d.parameters })),
  };
}

export const countryPacksMock: CountryPacksApi = {
  list: () => respond(list()),
  async get(code) {
    const d = details().find((x) => x.code === code.toUpperCase());
    if (!d) throw invalidField("code", `We don't have a country pack for ${code.toUpperCase()}.`, "pack_not_found");
    return respond(d);
  },
  setEnabled: (codes) =>
    act(() => {
      requirePermission("settings:manage");
      const wanted: string[] = [];
      for (const raw of codes) {
        const code = raw.toUpperCase();
        if (!KNOWN_PACKS.includes(code)) throw invalidField("codes", `We don't have a country pack for ${code}.`, "pack_not_found");
        if (code === MOCK_HOME_PACK) throw invalidField("codes", `${code} is your own country's pack; it is always on.`, "pack_is_home");
        if (!wanted.includes(code)) wanted.push(code);
      }
      const before = enabled.filter((c) => c !== MOCK_HOME_PACK);
      const added = wanted.filter((c) => !before.includes(c));
      const removed = before.filter((c) => !wanted.includes(c));
      enabled = [MOCK_HOME_PACK, ...wanted];
      if (added.length || removed.length) {
        audit({ subject_type: "tenant", subject_id: null, action: "update", summary: `Country packs: ${[...added.map((c) => `+${c}`), ...removed.map((c) => `−${c}`)].join(", ")}`, diffs: [{ field: "country_packs", label: "Country packs", masked: false, old: before, new: wanted }] });
      }
      return list();
    }),
};

export function registerCountryPacksMockOps(): void {
  defineMockOp("list_country_packs", () => countryPacksMock.list());
  defineMockOp("get_country_pack", ({ path }) => countryPacksMock.get(path!.code));
  defineMockOp("set_workspace_country_packs", ({ body }) => countryPacksMock.setEnabled(body!.codes));
}
registerCountryPacksMockOps();
