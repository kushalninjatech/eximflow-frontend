"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  PARTY_TYPES,
  useParties,
  usePartiesViewPreferences,
  useSavePartiesViewPreferences,
  type PartiesGroupBy,
  type PartiesLayout,
  type PartiesViewPreferences,
  type PartyRow,
  type PartyType,
} from "@/lib/api/parties";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { IconSearch } from "@/components/ui/icons";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { GroupedBoard, GroupedList } from "@/components/orders/views/grouped";
import { initialsOf } from "@/components/orders/views/parts";
import { ViewToolbar } from "@/components/orders/views/toolbar";
import { channelInfo, groupParties, locationOf, openText, typeLabel } from "./party-groups";
import { PartyDetailPanel } from "./party-detail";

const DEFAULT_PREFS: PartiesViewPreferences = { layout: "split", group_by: "type", show_empty: false };

const LAYOUTS: { key: PartiesLayout; label: string }[] = [
  { key: "split", label: "Split" },
  { key: "list", label: "List" },
  { key: "board", label: "Board" },
];

const GROUP_OPTIONS: { key: PartiesGroupBy; label: string }[] = [
  { key: "type", label: "Type" },
  { key: "channel", label: "Channel" },
];

type TypeFilter = PartyType | "all";

function Directory({ rows, current, onPick, hiddenOnPhone }: { rows: PartyRow[]; current: string | null; onPick: (id: string) => void; hiddenOnPhone: boolean }) {
  return (
    <section
      aria-label="Directory"
      className={cn("min-w-0 flex-[1_1_320px] border-line-soft bg-sunken shell:max-w-[400px] shell:border-r", hiddenOnPhone && "max-shell:hidden")}
    >
      <ul className="m-0 list-none p-0">
        {rows.map((p) => {
          const on = p.id === current;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p.id)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex min-h-14 w-full items-center gap-2.5 border-b border-l-[3px] border-b-canvas py-[11px] pl-[13px] pr-4 text-left text-ink transition-colors hover:bg-subtle",
                  on ? "border-l-action bg-white" : "border-l-transparent bg-transparent",
                )}
              >
                <span aria-hidden="true" className="flex size-[30px] shrink-0 items-center justify-center rounded-control bg-line-soft text-[11px] font-semibold text-ink-3">
                  {initialsOf(p.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{p.name}</span>
                  <span className="block text-[12px] text-ink-4">
                    {typeLabel(p.type)} · {locationOf(p)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="mono block text-[12px] text-ink-3">{openText(p)}</span>
                  <span className="text-[11px] text-ink-4">{channelInfo(p.preferred_channel).label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PartiesScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("id");

  const prefsQ = usePartiesViewPreferences();
  const savePrefs = useSavePartiesViewPreferences();
  const prefs = prefsQ.data ?? DEFAULT_PREFS;
  const setPrefs = (patch: Partial<PartiesViewPreferences>) => savePrefs.mutate({ ...prefs, ...patch });

  const [type, setType] = useState<TypeFilter>("all");
  const [q, setQ] = useState("");
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  // One directory request; the type chips need counts across all types, so type filtering happens here.
  const list = useParties({ q: q.trim() || undefined });
  const all = list.data?.items;
  const rows = useMemo(() => (all ?? []).filter((p) => type === "all" || p.type === type), [all, type]);
  const current = requested && rows.some((p) => p.id === requested) ? requested : (rows[0]?.id ?? null);

  const select = useCallback((id: string | null) => router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false }), [router, pathname]);

  const groups = useMemo(() => groupParties(rows, prefs.group_by, prefs.show_empty, requested), [rows, prefs.group_by, prefs.show_empty, requested]);
  const counts = list.data?.counts;
  const typeChips: { key: TypeFilter; label: string; n?: number }[] = [
    { key: "all", label: "All", n: counts?.all },
    ...PARTY_TYPES.map((t) => ({ key: t.key as TypeFilter, label: t.plural, n: counts?.[t.key] })),
  ];

  const pick = (id: string) => {
    select(id);
    if (prefs.layout !== "split") setPrefs({ layout: "split" });
  };

  const split = prefs.layout === "split";
  // Phones show the directory until a party is opened, then the detail full-width with a way back.
  const phoneDetail = !!requested && !!current;

  return (
    <>
      <PageHeader
        title="Parties"
        meta="Everyone you trade with, and what you have learned about them"
        actions={
          <ButtonLink href="/onboarding?step=import" variant="primary" className="max-shell:h-11">
            Add party
          </ButtonLink>
        }
      />
      <div className={cn("flex flex-wrap items-center gap-2 border-b border-line-soft px-6 py-3 max-md:px-4", split && phoneDetail && "max-shell:hidden")}>
        <div role="group" aria-label="Party type" className="flex flex-wrap gap-2">
          {typeChips.map((t) => {
            const on = t.key === type;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setType(t.key)}
                className={cn(
                  "press h-7 rounded-[14px] border px-[11px] text-[12.5px] max-shell:h-11 max-shell:px-3.5",
                  on ? "border-ink bg-ink text-white" : "border-control bg-white text-ink-2 hover:bg-subtle",
                )}
              >
                {t.label} <span className={cn("mono", on ? "text-ink-6" : "text-ink-5")}>{t.n ?? ""}</span>
              </button>
            );
          })}
        </div>
        <label className="ml-auto flex h-[30px] min-w-[200px] items-center gap-2 rounded-control border border-control px-2.5 text-ink-4 focus-within:border-action max-md:ml-0 max-md:h-11 max-md:w-full">
          <IconSearch size={14} />
          <span className="sr-only">Search parties</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, ID, city"
            className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-ink outline-none"
          />
        </label>
      </div>
      <div className={cn("px-6 pt-3.5 max-md:px-4", split && phoneDetail && "max-shell:hidden")}>
        <ViewToolbar
          layouts={LAYOUTS}
          layout={prefs.layout}
          onLayout={(layout) => setPrefs({ layout })}
          groupOptions={GROUP_OPTIONS}
          groupBy={prefs.group_by}
          onGroupBy={(group_by) => setPrefs({ group_by })}
          showEmpty={prefs.show_empty}
          onShowEmpty={(show_empty) => setPrefs({ show_empty })}
          countText={`${rows.length} ${rows.length === 1 ? "item" : "items"} · grouped by ${prefs.group_by}`}
        />
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !all ? (
        <div className="flex flex-col gap-2 px-6 py-4" aria-label="Loading parties">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title={q.trim() ? "No parties match your search" : "No parties of this type yet"}>
          {q.trim() ? "Try a name, city or registration number." : "Import parties from Excel or Tally, or add one by hand."}
        </EmptyState>
      ) : split ? (
        <div className="mt-3.5 flex min-h-0 flex-1 flex-wrap border-t border-line-soft">
          <Directory rows={rows} current={current} onPick={select} hiddenOnPhone={phoneDetail} />
          {current && (
            <div className={cn("flex min-w-0 flex-[999_1_480px]", !phoneDetail && "max-shell:hidden")}>
              <PartyDetailPanel id={current} onBack={() => select(null)} />
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 px-6 pb-10 pt-3.5 max-md:px-4">
          {prefs.layout === "list" ? (
            <GroupedList groups={groups} folded={folded} onToggle={(k) => setFolded((f) => ({ ...f, [k]: !f[k] }))} onPick={pick} codeWidth="w-[120px]" label="Parties list" />
          ) : (
            <GroupedBoard groups={groups} onPick={pick} label="Parties board" />
          )}
        </div>
      )}
    </>
  );
}
