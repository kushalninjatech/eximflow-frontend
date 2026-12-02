"use client";

// SET-11 Country packs: the countries whose rules you trade under, and their effective-dated parameters.
import { useMemo, useState } from "react";
import { canToggle, needsVerification, parameterTimelines, sortPacks, type CountryPackDetail, type CountryPackSummary, type ParameterTimeline } from "@/lib/api/country-packs";
import { usePackDetail, usePackList, useTogglePack } from "@/lib/api/country-packs/hooks";
import { Callout, Drawer, Flag, Pill, Switch, TextInput } from "@/components/ui";
import { IconSearch, IconChevronRight } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import { packRequiredDocuments, type TradeDirection } from "@/lib/packs";
import { cn } from "@/lib/cn";
import { DATE_Y, DrawerBody, Eyebrow, Panel, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT } from "../kit";

/** Pack code → a flag to show (EU and the global pack have none of their own). */
const flagOf = (code: string) => (code.length === 2 && code !== "EU" ? code : null);

export function CountryPacksScreen() {
  const { t } = useSettingsT();
  const has = useHas();
  const canEdit = has("settings:manage");
  const q = usePackList();
  const toggle = useTogglePack();
  const run = useRun();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const items = useMemo(() => sortPacks(q.data?.items ?? []).filter((p) => !search || `${p.name} ${p.code}`.toLowerCase().includes(search.toLowerCase())), [q.data, search]);
  return (
    <SettingsPage screen="SET-11" title={t("sections.country-packs.label")} description={t("packs.intro")}>
      {!canEdit && <ReadOnlyNote>{t("packs.readOnly")}</ReadOnlyNote>}
      <QueryGate query={q} skeleton={<div className="skeleton h-[420px] rounded-card" />}>
        {() => (
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-4 py-2.5">
              <TextInput label={t("packs.search")} labelHidden value={search} onChange={setSearch} placeholder={t("packs.searchPlaceholder")} leading={<IconSearch size={14} />} clearable className="w-full sm:w-[260px]" />
              <span className="text-[12.5px] text-ink-4">{t("packs.enabledCount", { count: q.data!.enabled.length })}</span>
            </div>
            <ul className="m-0 list-none divide-y divide-hairline p-0">
              {items.map((p) => (
                <PackRow
                  key={p.code}
                  pack={p}
                  canEdit={canEdit}
                  onOpen={() => setOpen(p.code)}
                  onToggle={(on) => run(() => toggle.mutateAsync({ list: q.data!, code: p.code, on }), { success: on ? t("packs.turnedOn", { name: p.name }) : t("packs.turnedOff", { name: p.name }) })}
                />
              ))}
              {!items.length && <li className="px-4 py-10 text-center text-[13px] text-ink-4">{t("packs.noMatch")}</li>}
            </ul>
          </Panel>
        )}
      </QueryGate>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={items.find((p) => p.code === open)?.name ?? q.data?.items.find((p) => p.code === open)?.name ?? ""} description={t("packs.drawerBody")} size="md">
        {open && <PackDetail code={open} />}
      </Drawer>
    </SettingsPage>
  );
}

function PackRow({ pack: p, canEdit, onOpen, onToggle }: { pack: CountryPackSummary; canEdit: boolean; onOpen: () => void; onToggle: (on: boolean) => void }) {
  const { t } = useSettingsT();
  const flag = flagOf(p.code);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 items-center gap-3 text-start">
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-control bg-subtle">{flag ? <Flag country={flag} size={20} /> : <span className="mono text-[11px] font-semibold text-ink-3">{p.code}</span>}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[13.5px] font-medium text-ink group-hover:underline">{p.name}</span>
            {p.home && <Pill tone="ok">{t("packs.home")}</Pill>}
          </span>
          <span className="block truncate text-[12px] text-ink-4">
            {t("packs.summary", { currency: p.default_currency, params: p.parameters, programmes: p.incentive_programmes })}
            {p.realises_proceeds ? ` · ${t("packs.realises")}` : ""}
          </span>
        </span>
        <IconChevronRight size={14} className="shrink-0 text-ink-5 rtl:-scale-x-100" />
      </button>
      <Switch checked={p.enabled || p.home} disabled={!canEdit || !canToggle(p)} onChange={onToggle} ariaLabel={p.home ? t("packs.homeLocked", { name: p.name }) : t("packs.toggle", { name: p.name })} />
    </li>
  );
}

function PackDetail({ code }: { code: string }) {
  const q = usePackDetail(code);
  return (
    <DrawerBody>
      <QueryGate query={q} fields={8}>
        {() => <DetailBody pack={q.data!} />}
      </QueryGate>
    </DrawerBody>
  );
}

function DetailBody({ pack }: { pack: CountryPackDetail }) {
  const { t } = useSettingsT();
  const today = new Date().toISOString().slice(0, 10);
  const timelines = parameterTimelines(pack.parameters_list, today);
  const verify = needsVerification(pack.parameters_list);
  const group = (title: string, items: { code: string; name: string }[]) =>
    items.length ? (
      <section className="flex flex-col gap-1.5">
        <Eyebrow>{title}</Eyebrow>
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {items.map((x) => (
            <li key={x.code}>
              <Pill>
                {x.name} {x.name !== x.code && <span className="mono font-normal text-ink-4">{x.code}</span>}
              </Pill>
            </li>
          ))}
        </ul>
      </section>
    ) : null;
  return (
    <div className="flex flex-col gap-5">
      <dl className="m-0 grid grid-cols-2 gap-3 text-[13px]">
        <div>
          <dt className="text-[12px] text-ink-4">{t("packs.currency")}</dt>
          <dd className="mono m-0 text-ink">{pack.default_currency}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-ink-4">{t("packs.tariff")}</dt>
          <dd className="m-0 text-ink">{pack.tariff || "—"}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-ink-4">{t("packs.fiscalYear")}</dt>
          <dd className="m-0 text-ink">{formatDate(`2026-${String(pack.fiscal_year_start_month || 1).padStart(2, "0")}-15T12:00:00Z`, { month: "long" }, "UTC")}</dd>
        </div>
        {pack.customs_systems.length > 0 && (
          <div className="col-span-2">
            <dt className="text-[12px] text-ink-4">{t("packs.customsSystems")}</dt>
            <dd className="m-0 text-ink">{pack.customs_systems.join(", ")}</dd>
          </div>
        )}
      </dl>
      {verify.length > 0 && <Callout tone="warn" title={t("packs.verifyTitle", { count: verify.length })}>{verify.map((v) => `${v.label}: ${v.verify}`).join(" · ")}</Callout>}
      {group(t("packs.taxIds"), pack.tax_ids)}
      {group(t("packs.registrations"), pack.registrations)}
      {group(t("packs.declarations"), pack.declarations)}
      {group(t("packs.programmes"), pack.programmes)}
      <RequiredDocuments code={pack.code} />
      {pack.realisation && (
        <section className="flex flex-col gap-1.5">
          <Eyebrow>{t("packs.realisation")}</Eyebrow>
          <p className="m-0 text-[13px] text-ink-2">
            {pack.realisation.name}
            {pack.realisation.default_months ? ` · ${t("packs.months", { count: pack.realisation.default_months })}` : ""}
          </p>
          {pack.realisation.notes.map((n, i) => (
            <p key={i} className="m-0 text-[12.5px] text-ink-4">
              {n}
            </p>
          ))}
        </section>
      )}
      {pack.remittance && (
        <section className="flex flex-col gap-1.5">
          <Eyebrow>{t("packs.remittance")}</Eyebrow>
          <p className="m-0 text-[13px] text-ink-2">{pack.remittance.name}</p>
        </section>
      )}
      {timelines.length > 0 && (
        <section className="flex flex-col gap-2">
          <Eyebrow>{t("packs.parameters")}</Eyebrow>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {timelines.map((tl) => (
              <Timeline key={tl.key} tl={tl} />
            ))}
          </ul>
        </section>
      )}
      {pack.notes.length > 0 && (
        <section className="flex flex-col gap-1">
          <Eyebrow>{t("packs.notes")}</Eyebrow>
          {pack.notes.map((n, i) => (
            <p key={i} className="m-0 text-[12.5px] leading-[18px] text-ink-3">
              {n}
            </p>
          ))}
        </section>
      )}
      {pack.sources.length > 0 && <p className="m-0 text-[12px] text-ink-4">{t("packs.sources", { list: pack.sources.join(" · ") })}</p>}
    </div>
  );
}

/** The documents the pack requires per direction (plan §7; lib/pack-documents). */
function RequiredDocuments({ code }: { code: string }) {
  const { t } = useSettingsT();
  const dirs: TradeDirection[] = ["export", "import"];
  return (
    <section data-testid="pack-required-documents" className="flex flex-col gap-2">
      <Eyebrow>{t("packs.requiredDocuments")}</Eyebrow>
      <div className="grid gap-3 sm:grid-cols-2">
        {dirs.map((dir) => (
          <div key={dir} className="flex flex-col gap-1.5 rounded-card border border-hairline bg-panel p-3">
            <span className="text-[12px] font-medium text-ink-3">{t(`packs.direction.${dir}`)}</span>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {packRequiredDocuments(code, dir).map((d) => (
                <li key={`${d.code}:${d.name}`} className="flex flex-col text-[13px] leading-[18px] text-ink">
                  <span>{d.name}</span>
                  {d.when && <span className="text-[12px] text-ink-4">{d.when}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Timeline({ tl }: { tl: ParameterTimeline }) {
  const { t } = useSettingsT();
  const val = (v: string, unit: string | null) => (unit ? `${v} ${unit}` : v);
  const range = (from: string | null, to: string | null) => (from && to ? t("packs.range", { from: formatDate(from, DATE_Y), to: formatDate(to, DATE_Y) }) : from ? t("packs.since", { date: formatDate(from, DATE_Y) }) : to ? t("packs.until", { date: formatDate(to, DATE_Y) }) : t("packs.always"));
  return (
    <li className="rounded-card border border-hairline bg-panel p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-ink">{tl.label}</span>
        <span className="mono tabular text-[13px] font-semibold text-ink">{tl.current ? val(tl.current.value, tl.unit) : t("common.notStated")}</span>
      </div>
      {tl.current && <div className="mt-0.5 text-[12px] text-ink-4">{range(tl.current.effective_from, tl.current.effective_to)}{tl.current.applies_to ? ` · ${tl.current.applies_to}` : ""}</div>}
      {(tl.upcoming.length > 0 || tl.history.length > 0) && (
        <ol className="m-0 mt-2 flex list-none flex-col gap-1 border-s border-line ps-3 text-[12px]">
          {tl.upcoming.map((p, i) => (
            <li key={`u${i}`} className="text-action">
              {t("packs.announced", { value: val(p.value, tl.unit), when: range(p.effective_from, p.effective_to) })}
            </li>
          ))}
          {[...tl.history].reverse().map((p, i) => (
            <li key={`h${i}`} className={cn("text-ink-4")}>
              {t("packs.before", { value: val(p.value, tl.unit), when: range(p.effective_from, p.effective_to) })}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}
