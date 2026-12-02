"use client";

// W-01 List page — saved views (personal and team) and the remembered layout per page.
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/core";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/overlay";
import { IconChevronDown } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import {
  VIEW_PAGES,
  etagOf,
  useCreateSavedView,
  useDeleteSavedView,
  usePutViewPreference,
  useSavedViews,
  useSetTeamDefault,
  useUpdateSavedView,
  useViewPreference,
  type SavedView,
  type ViewFilters,
  type ViewLayout,
} from "@/lib/api/saved-views";
import { Menu, type MenuItem } from "../_adapters/menu";
import { usePatternsT } from "../i18n";
import { IconBookmark, IconUsers as IconTeam, IconUser } from "@/components/ui/icons";
import { decodeClause, encodeClause, type FilterClause } from "./filters";
import { decodeSort, encodeSort, type ListSnapshot, type ListState } from "./url-state";

export function snapshotToViewFilters(s: ListSnapshot): ViewFilters {
  const out: ViewFilters = {};
  if (s.filters.length) out.f = s.filters.map(encodeClause);
  if (s.q.trim()) out.q = s.q.trim();
  if (s.quick.length) out.qf = s.quick;
  if (s.sort.length) out.s = encodeSort(s.sort);
  if (s.density !== "comfortable") out.d = s.density;
  if (s.archived) out.arch = true;
  return out;
}

export function viewToSnapshot(v: Pick<SavedView, "filters" | "layout" | "group_by" | "id">): Partial<ListSnapshot> {
  const f = (v.filters ?? {}) as ViewFilters;
  return {
    view: v.layout,
    group: v.group_by ?? null,
    filters: (f.f ?? []).map(decodeClause).filter((c): c is FilterClause => !!c),
    q: f.q ?? "",
    quick: f.qf ?? [],
    sort: decodeSort(f.s ?? null),
    density: f.d ?? "comfortable",
    archived: !!f.arch,
    savedView: v.id,
  };
}

/** Whether the page still matches the view it was opened from. */
export function matchesView(list: ListSnapshot, v: SavedView): boolean {
  const s = viewToSnapshot(v);
  return (
    list.view === s.view &&
    list.group === s.group &&
    JSON.stringify(snapshotToViewFilters(list)) === JSON.stringify(snapshotToViewFilters({ ...list, ...s } as ListSnapshot))
  );
}

function SaveViewDialog({ open, onClose, onSave, saving, initialName = "", canTeam }: { open: boolean; onClose: () => void; onSave: (name: string, scope: "user" | "team") => void; saving: boolean; initialName?: string; canTeam: boolean }) {
  const t = usePatternsT();
  const [name, setName] = useState(initialName);
  const [scope, setScope] = useState<"user" | "team">("user");
  return (
    <Dialog open={open} onClose={onClose} title={t("views.saveTitle")}>
      <form noValidate
        className="flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name.trim(), scope);
        }}
      >
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {t("views.name")}
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("views.namePlaceholder")} className="h-9 rounded-control border border-control bg-panel px-3 text-[14px] font-normal outline-none focus:border-action max-md:h-11 pointer-coarse:h-11" />
        </label>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] font-medium">{t("views.whoSees")}</legend>
          {(["user", "team"] as const).map((s) => (
            <label key={s} className={cn("flex cursor-pointer items-start gap-2.5 rounded-control border p-3 text-[13px]", scope === s ? "border-action bg-action-tint" : "border-line hover:bg-subtle", s === "team" && !canTeam && "cursor-not-allowed opacity-50")}>
              <input type="radio" name="scope" value={s} checked={scope === s} disabled={s === "team" && !canTeam} onChange={() => setScope(s)} className="mt-0.5 accent-action" />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{s === "user" ? t("views.personal") : t("views.team")}</span>
                <span className="text-ink-3">{s === "user" ? t("views.personalHint") : t("views.teamHint")}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 rounded-control px-3 text-[13px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!name.trim() || saving} className="h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-50 max-md:h-11 pointer-coarse:h-11">
            {saving ? t("common.saving") : t("views.save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * The "Views" menu in a list header: apply a personal or team view, save the current state as a view, update,
 * rename, delete, make it the team default. `canManageTeam` comes from permissions (owners/admins).
 */
export function SavedViewsMenu<Row>({ list, allLabel, canManageTeam = true, className }: { list: ListState<Row>; allLabel: string; canManageTeam?: boolean; className?: string }) {
  const l = list;
  const t = usePatternsT();
  const toast = useToast();
  const views = useSavedViews(l.page);
  const create = useCreateSavedView();
  const update = useUpdateSavedView();
  const remove = useDeleteSavedView();
  const teamDefault = useSetTeamDefault(l.page);
  const [dialog, setDialog] = useState<null | { mode: "create" } | { mode: "rename"; view: SavedView }>(null);

  const all = views.data ?? [];
  const current = all.find((v) => v.id === l.savedView) ?? null;
  const modified = current ? !matchesView(l, current) : false;
  const personal = all.filter((v) => v.scope === "user");
  const team = all.filter((v) => v.scope === "team");

  const apply = (v: SavedView | null) => {
    if (!v) l.set({ ...l.defaults, savedView: null });
    else l.set(viewToSnapshot(v));
  };

  const body = () => ({ filters: snapshotToViewFilters(l) as SavedView["filters"], layout: l.view as ViewLayout, group_by: l.group, show_empty: false });

  const viewItems = (vs: SavedView[], section: string, icon: React.ReactNode): MenuItem[] =>
    vs.map((v, i) => ({ id: v.id, label: v.name, icon, section: i === 0 ? section : undefined, separator: i === 0, checked: v.id === l.savedView, onSelect: () => apply(v) }));

  const items: MenuItem[] = [
    { id: "all", label: allLabel, checked: !l.savedView && !l.isFiltered, onSelect: () => apply(null) },
    ...viewItems(personal, t("views.personal"), <IconUser size={14} />),
    ...viewItems(team, t("views.team"), <IconTeam size={14} />),
    { id: "save", label: t("views.saveCurrent"), separator: true, onSelect: () => setDialog({ mode: "create" }) },
  ];
  if (current && (current.scope === "user" || canManageTeam)) {
    if (modified)
      items.push({
        id: "update",
        label: t("views.update", { name: current.name }),
        onSelect: () =>
          update.mutate(
            { path: { saved_view_id: current.id }, body: body(), ifMatch: etagOf(current) },
            { onSuccess: () => toast(t("views.updated", { name: current.name })), onError: (e) => toast(errorMessage(e), { tone: "block" }) },
          ),
      });
    items.push({ id: "rename", label: t("views.rename"), onSelect: () => setDialog({ mode: "rename", view: current }) });
    if (canManageTeam && VIEW_PAGES.includes(l.page as never))
      items.push({
        id: "default",
        label: t("views.makeTeamDefault"),
        onSelect: () => teamDefault.mutate(body(), { onSuccess: () => toast(t("views.teamDefaultSet", { name: current.name })) }),
      });
    items.push({
      id: "delete",
      label: t("views.delete"),
      tone: "danger",
      onSelect: () =>
        remove.mutate(
          { path: { saved_view_id: current.id }, ifMatch: etagOf(current) },
          {
            onSuccess: () => {
              l.set({ savedView: null });
              toast(t("views.deleted", { name: current.name }));
            },
          },
        ),
    });
  }

  return (
    <>
      <Menu
        label={t("views.menu")}
        align="start"
        className="min-w-[240px]"
        trigger={(p) => (
          <button
            {...p}
            type="button"
            className={cn("press inline-flex h-8 max-w-[260px] items-center gap-1.5 rounded-control px-2 text-[13px] text-ink-2 hover:bg-hover max-md:h-11 pointer-coarse:h-11", className)}
          >
            <IconBookmark size={14} className="text-ink-4" />
            <span className="truncate font-medium">{current ? current.name : l.isFiltered ? t("views.unsaved") : allLabel}</span>
            {modified && <span className="size-1.5 shrink-0 rounded-full bg-action" aria-label={t("views.modified")} />}
            <IconChevronDown size={12} className="text-ink-4" />
          </button>
        )}
        items={items}
      />
      {dialog && (
        <SaveViewDialog
          open
          canTeam={canManageTeam}
          initialName={dialog.mode === "rename" ? dialog.view.name : ""}
          saving={create.isPending || update.isPending}
          onClose={() => setDialog(null)}
          onSave={(name, scope) => {
            if (dialog.mode === "rename") {
              update.mutate(
                { path: { saved_view_id: dialog.view.id }, body: { name }, ifMatch: etagOf(dialog.view) },
                { onSuccess: () => setDialog(null), onError: (e) => toast(errorMessage(e), { tone: "block" }) },
              );
              return;
            }
            create.mutate(
              { body: { page: l.page as SavedView["page"], name, scope, ...body() } },
              {
                onSuccess: (v) => {
                  setDialog(null);
                  if (v) l.set({ savedView: v.id });
                  toast(t("views.saved", { name }));
                },
                onError: (e) => toast(errorMessage(e), { tone: "block" }),
              },
            );
          }}
        />
      )}
    </>
  );
}

const LIST_KEYS = ["v", "q", "f", "qf", "g", "s", "d", "arch", "sv"];

/**
 * Remember the page's layout per person (`/me/view-preferences/{page}`): a fresh visit (no list params in the URL)
 * opens the remembered or team-default layout; changing layout, grouping or density saves it (debounced).
 */
export function useRememberedView<Row>(list: ListState<Row>, enabled = true) {
  const l = list;
  const known = VIEW_PAGES.includes(l.page as never);
  const on = enabled && known;
  const pref = useViewPreference(l.page, on);
  const put = usePutViewPreference();
  const applied = useRef(false);
  const { mutate } = put;

  useEffect(() => {
    if (!on || applied.current || !pref.data) return;
    applied.current = true;
    const params = new URLSearchParams(window.location.search);
    if (LIST_KEYS.some((k) => params.has(k)) || pref.data.source === "default") return;
    const s = viewToSnapshot({ ...pref.data, id: "" });
    l.set({ view: s.view, group: s.group, density: s.density, sort: s.sort, savedView: null }, { history: "replace" });
  }, [on, pref.data, l]);

  const key = `${l.view}|${l.group}|${l.density}|${encodeSort(l.sort)}`;
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!on || !applied.current) return;
    if (last.current === null) {
      last.current = key;
      return;
    }
    if (last.current === key) return;
    last.current = key;
    const id = setTimeout(() => {
      const filters: ViewFilters = {};
      if (l.sort.length) filters.s = encodeSort(l.sort);
      if (l.density !== "comfortable") filters.d = l.density;
      mutate({ path: { page: l.page as SavedView["page"] }, body: { layout: l.view as ViewLayout, group_by: l.group, filters: filters as SavedView["filters"], show_empty: false } });
    }, 800);
    return () => clearTimeout(id);
  }, [key, on, l, mutate]);
}
