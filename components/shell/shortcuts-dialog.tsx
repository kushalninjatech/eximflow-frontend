"use client";

// SH-09 Keyboard shortcuts (?): every shortcut in the registry, grouped, searchable.
import { useMemo, useState } from "react";
import { Drawer } from "./drawer";
import { ShellIcon } from "./nav-icons";
import { useShell } from "./shell-context";
import { Keys, useShortcuts, type ShortcutGroup } from "./shortcuts";
import { useT } from "./i18n";

const ORDER: ShortcutGroup[] = ["general", "navigation", "lists", "records", "approvals"];

export function ShortcutsDialog() {
  const t = useT("shell");
  const shell = useShell();
  const all = useShortcuts();
  const [q, setQ] = useState("");
  const open = shell.surface === "shortcuts";

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase();
    const visible = all.filter((s) => !s.hidden && (!query || s.label.toLowerCase().includes(query)));
    return ORDER.map((g) => ({ g, items: visible.filter((s) => s.group === g).sort((a, b) => a.label.localeCompare(b.label)) })).filter((x) => x.items.length);
  }, [all, q]);

  return (
    <Drawer open={open} onClose={shell.close} title={t("shortcuts.title")} width={460}>
      <div className="sticky top-0 z-10 border-b border-line bg-panel px-4 py-3 md:px-5">
        <label className="relative block">
          <span className="sr-only">{t("shortcuts.filter")}</span>
          <ShellIcon name="search" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input
            data-autofocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("shortcuts.filter")}
            className="h-9 w-full rounded-control border border-control bg-panel pe-3 ps-8 text-[13px] text-ink outline-none placeholder:text-ink-5 focus:border-action max-md:h-11 pointer-coarse:h-11"
          />
        </label>
      </div>
      <div className="px-4 pb-6 md:px-5">
        {groups.map(({ g, items }) => (
          <section key={g} className="pt-4">
            <h3 className="m-0 mb-1.5 text-[11.5px] font-medium text-ink-4">{t(`shortcuts.group.${g}`)}</h3>
            <dl className="m-0 divide-y divide-line-soft rounded-card border border-line">
              {items.map((s) => (
                <div key={s.id} className="flex min-h-10 items-center justify-between gap-3 px-3 py-1.5">
                  <dt className="text-[13px] text-ink-2">{s.label}</dt>
                  <dd className="m-0 shrink-0">
                    <Keys keys={s.keys} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {groups.length === 0 && <p className="py-10 text-center text-[13px] text-ink-4">{t("shortcuts.none")}</p>}
      </div>
    </Drawer>
  );
}
