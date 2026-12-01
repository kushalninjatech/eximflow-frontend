"use client";

// SET-01 Settings home: every section, searchable, with cheap status hints and the AI switches.
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useAiFeatures, useSetAiFeature } from "@/lib/api/me";
import { usePermissions } from "@/lib/permissions";
import { needsAttention } from "@/lib/api/registrations";
import { useRegistrations } from "@/lib/api/registrations/hooks";
import { useIntegrations } from "@/lib/api/integrations/hooks";
import { providerState } from "@/lib/api/integrations";
import { useShortcut } from "@/components/shell/shortcuts";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { TextInput, Switch, Pill, Kbd, Callout } from "@/components/ui";
import { IconSearch, IconChevronRight } from "@/components/ui/icons";
import { AiMark } from "@/components/ai";
import { ListEmpty } from "@/components/patterns";
import { cn } from "@/lib/cn";
import { groupSections, searchSections, visibleSections, type SettingsSection } from "../sections";
import { Panel, PanelHead, useHas, useLabel, useRun, useSettingsT } from "../kit";
import { DeletionBanner } from "../security/deletion";

export function SettingsHome() {
  const { t } = useSettingsT();
  const label = useLabel();
  const { permissions, ready } = usePermissions();
  const [q, setQ] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useShortcut({
    id: "settings-search",
    keys: "/",
    group: "lists",
    label: t("home.searchShortcut"),
    run: () => search.current?.focus(),
  });

  const localised = useMemo(
    () =>
      visibleSections(permissions).map((s) => ({
        ...s,
        label: label("sections", `${s.key}.label`, s.label),
        description: label("sections", `${s.key}.description`, s.description),
      })),
    [permissions, label],
  );
  const groups = groupSections(searchSections(localised, q));

  return (
    <div data-screen="SET-01" className="flex min-w-0 flex-col">
      <PageHeader title={t("home.title")} meta={t("home.meta")} />
      <DeletionBanner />
      <PageBody width="narrow">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="m-0 max-w-[60ch] text-[13.5px] leading-[21px] text-ink-3">{t("home.intro")}</p>
          <TextInput
            ref={search}
            label={t("home.search")}
            labelHidden
            value={q}
            onChange={setQ}
            clearable
            placeholder={t("home.searchPlaceholder")}
            leading={<IconSearch size={14} />}
            trailing={<Kbd keys="/" />}
            className="md:w-[320px]"
          />
        </div>

        {!ready ? (
          <div aria-busy="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="skeleton h-[86px] rounded-card" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <Panel>
            <ListEmpty title={t("home.noMatch", { q })} body={t("home.noMatchBody")} filtered={false} />
          </Panel>
        ) : (
          groups.map((g) => (
            <section key={g.group} aria-labelledby={`grp-${g.group}`} className="flex flex-col gap-2.5">
              <h2 id={`grp-${g.group}`} className="eyebrow m-0 text-ink-4">
                {label("groups", g.group, g.label)}
              </h2>
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((s, i) => (
                  <li key={s.key} className="stagger" style={{ ["--i" as string]: i }}>
                    <SectionTile section={s} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}

        {!q && <AiFeaturesCard />}
      </PageBody>
    </div>
  );
}

function SectionTile({ section: s }: { section: SettingsSection }) {
  return (
    <Link
      href={s.href}
      className="group flex h-full min-h-[86px] flex-col gap-1 rounded-card border border-hairline bg-panel p-3.5 shadow-raise transition-[border-color,box-shadow,transform] duration-200 ease-[var(--ease-out-expo)] hover:-translate-y-px hover:border-line hover:shadow-lift focus-visible:outline-2 focus-visible:outline-action"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[14px] font-semibold text-ink">{s.label}</span>
        <IconChevronRight size={14} className="mt-0.5 shrink-0 text-ink-5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:-scale-x-100" />
      </div>
      <span className="text-[12.5px] leading-[18px] text-ink-4">{s.description}</span>
      <span className="mt-auto" />
      <TileHint sectionKey={s.key} />
    </Link>
  );
}

/** One cheap status line per tile where the data is already at hand. */
function TileHint({ sectionKey }: { sectionKey: string }) {
  if (sectionKey === "registrations") return <RegistrationsHint />;
  if (sectionKey === "integrations") return <IntegrationsHint />;
  return null;
}

function RegistrationsHint() {
  const { t } = useSettingsT();
  const regs = useRegistrations();
  const n = regs.data ? needsAttention(regs.data).length : 0;
  if (!n) return null;
  return (
    <Pill tone="warn" className="mt-1.5 self-start">
      {t("home.hints.registrations", { count: n })}
    </Pill>
  );
}

function IntegrationsHint() {
  const { t } = useSettingsT();
  const q = useIntegrations();
  const providers = q.data?.providers ?? [];
  const attention = providers.filter((p) => providerState(p) === "needs_attention").length;
  const connected = providers.filter((p) => providerState(p) === "connected").length;
  if (attention)
    return (
      <Pill tone="warn" className="mt-1.5 self-start">
        {t("home.hints.integrationsAttention", { count: attention })}
      </Pill>
    );
  if (connected)
    return (
      <Pill tone="ok" className="mt-1.5 self-start">
        {t("home.hints.integrationsConnected", { count: connected })}
      </Pill>
    );
  return null;
}

/** SET-01 AI switches: per-feature toggles with the manual twin and why a feature is off. */
function AiFeaturesCard() {
  const { t } = useSettingsT();
  const has = useHas();
  const q = useAiFeatures();
  const set = useSetAiFeature();
  const run = useRun();
  const canManage = has("automations:manage");
  const data = q.data;
  if (q.isPending) return <div className="skeleton h-[220px] rounded-card" aria-hidden="true" />;
  if (!data) return null;
  return (
    <Panel as="section" aria-labelledby="ai-features-h">
      <PanelHead
        title={
          <span id="ai-features-h" className="inline-flex items-center gap-2">
            <AiMark size={14} />
            {t("home.ai.title")}
          </span>
        }
        meta={
          data.enabled
            ? t("home.ai.metaOn", {
                count: data.features.filter((f) => f.enabled).length,
                total: data.features.length,
              })
            : data.reason_label
        }
      />
      {!data.enabled && (
        <div className="px-4 pt-3">
          <Callout tone="info">{t("home.ai.offBody")}</Callout>
        </div>
      )}
      <ul className="m-0 grid list-none p-0 lg:grid-cols-2 [&>li]:border-b [&>li]:border-hairline lg:[&>li:nth-child(odd)]:border-e">
        {data.features.map((f) => (
          <li key={f.key} className="flex items-start gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-medium text-ink">{f.name}</span>
                {!f.enabled && f.reason !== "on" && <span className="text-[12px] text-ink-4">{f.reason_label}</span>}
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] leading-[18px] text-ink-4">{f.description}</p>
              <p className={cn("m-0 mt-1 text-[12px] leading-[17px] text-ink-4")}>
                <span className="font-medium text-ink-3">{t("home.ai.manual")}</span> {f.manual}
              </p>
            </div>
            <Switch
              checked={f.enabled}
              ariaLabel={t("home.ai.toggle", { name: f.name })}
              disabled={!canManage || !f.can_enable || set.isPending}
              onChange={(on) =>
                run(
                  () =>
                    set.mutateAsync({
                      path: { key: f.key },
                      body: { enabled: on },
                    }),
                  {
                    success: on ? t("home.ai.turnedOn", { name: f.name }) : t("home.ai.turnedOff", { name: f.name }),
                  },
                )
              }
            />
          </li>
        ))}
      </ul>
      {!canManage && <p className="m-0 border-t border-line-soft px-4 py-2.5 text-[12.5px] text-ink-4">{t("home.ai.readOnly")}</p>}
    </Panel>
  );
}
