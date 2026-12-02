"use client";

/**
 * Assist panel (plan §4): the right-hand 400 px panel opened with "Ask Purser" (⌘J). One slot per tab:
 * Purser · AI activity · Suggestions · Comments. The shell ships quiet defaults; modules fill a tab by
 * registering the same id while their screen is mounted:
 *
 *   useAssistTab({ id: "comments", order: 40, label: tc("title"), render: () => <Comments subject={…} /> });
 *
 * Pushes the content aside from 1280 px, overlays it below that, full screen on phones.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useAiEnabled } from "./ai-state";
import { itemForPath } from "./nav";
import { ShellIcon, type ShellIconName } from "./nav-icons";
import { useShell } from "./shell-context";
import { useShellState } from "./shell-state";
import { useT } from "./i18n";

export interface AssistTab {
  id: string;
  label: string;
  icon?: ShellIconName;
  /** Lower first. Defaults: purser 10, activity 20, suggestions 30, comments 40. */
  order: number;
  /** Hidden when the AI layer is off. */
  ai?: boolean;
  /** Small count on the tab (suggestions waiting, unread comments). */
  count?: number;
  render: () => ReactNode;
}

let tabs: AssistTab[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Register (or override, by id) an assist tab. Returns the unregister function. */
export function registerAssistTab(tab: AssistTab): () => void {
  tabs = [...tabs.filter((x) => x.id !== tab.id), tab];
  emit();
  return () => {
    tabs = tabs.filter((x) => x !== tab);
    emit();
  };
}

function useRegistered(): AssistTab[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => tabs,
    () => tabs,
  );
}

/** Fill an assist tab while this component is mounted (a module's version replaces the shell default). */
export function useAssistTab(tab: AssistTab | null): void {
  const render = useRef(tab?.render);
  useEffect(() => {
    render.current = tab?.render;
  });
  const { id, label, icon, order, ai, count } = tab ?? {};
  useEffect(() => {
    if (!id || !label || order === undefined) return;
    return registerAssistTab({ id, label, icon, order, ai, count, render: () => render.current?.() });
  }, [id, label, icon, order, ai, count]);
}

// ---------- shell defaults ----------

function Placeholder({ icon, title, body, children }: { icon: ShellIconName; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="flex size-10 items-center justify-center rounded-full border border-line text-ink-5">
        <ShellIcon name={icon} size={18} />
      </span>
      <p className="m-0 text-[14px] font-medium text-ink">{title}</p>
      <p className="m-0 max-w-[280px] text-[12.5px] leading-[18px] text-ink-4">{body}</p>
      {children}
    </div>
  );
}

const PROMPTS: Record<string, string[]> = {
  operations: ["assist.prompt.missVessel", "assist.prompt.waitingOnUs", "assist.prompt.thisWeek"],
  shipments: ["assist.prompt.missVessel", "assist.prompt.docsPending"],
  payments: ["assist.prompt.overdue", "assist.prompt.thisWeek"],
  default: ["assist.prompt.waitingOnUs", "assist.prompt.thisWeek"],
};

function PurserDefault() {
  const t = useT("shell");
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  const area = itemForPath(pathname)?.id ?? "default";
  const prompts = PROMPTS[area] ?? PROMPTS.default;
  const ask = (text: string) => text.trim() && router.push(`/purser?q=${encodeURIComponent(text.trim())}`);
  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 px-5 pb-4 pt-6">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="size-8 rounded-[9px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral" />
          <div>
            <p className="m-0 text-[14px] font-semibold">{t("assist.purserTitle")}</p>
            <p className="m-0 text-[12px] text-ink-4">{t("assist.purserSub")}</p>
          </div>
        </div>
        <p className="mb-2 mt-6 text-[11.5px] font-medium text-ink-4">{t("assist.tryAsking")}</p>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {prompts.map((k) => (
            <li key={k}>
              <button type="button" onClick={() => ask(t(k))} className="w-full rounded-control border border-line bg-panel px-3 py-2.5 text-start text-[13px] text-ink-2 transition-colors hover:border-ink-6 hover:bg-subtle max-md:min-h-11 pointer-coarse:min-h-11">
                {t(k)}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[12px] leading-[18px] text-ink-4">{t("assist.purserRule")}</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
        className="sticky bottom-0 border-t border-line bg-panel p-3"
      >
        <label className="sr-only" htmlFor="assist-ask">
          {t("assist.askLabel")}
        </label>
        <div className="flex items-end gap-2 rounded-card border border-control bg-panel p-1.5 focus-within:border-action">
          <textarea
            id="assist-ask"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(q);
              }
            }}
            rows={2}
            placeholder={t("assist.askPlaceholder")}
            className="min-h-10 flex-1 resize-none border-0 bg-transparent px-1.5 py-1 text-[13.5px] text-ink outline-none placeholder:text-ink-5"
          />
          <button type="submit" disabled={!q.trim()} className="press h-8 shrink-0 rounded-[8px] bg-ink px-3 text-[12.5px] font-medium text-on-ink disabled:opacity-40 max-md:h-11 pointer-coarse:h-11">
            {t("assist.ask")}
          </button>
        </div>
      </form>
    </div>
  );
}

const DEFAULT_TABS: AssistTab[] = [
  { id: "purser", label: "assist.tab.purser", icon: "sparkle", order: 10, ai: true, render: () => <PurserDefault /> },
  {
    id: "activity",
    label: "assist.tab.activity",
    icon: "aiActivity",
    order: 20,
    ai: true,
    render: () => <DefaultEmpty kind="activity" />,
  },
  { id: "suggestions", label: "assist.tab.suggestions", icon: "sparkle", order: 30, ai: true, render: () => <DefaultEmpty kind="suggestions" /> },
  { id: "comments", label: "assist.tab.comments", icon: "chat", order: 40, render: () => <DefaultEmpty kind="comments" /> },
];

function DefaultEmpty({ kind }: { kind: "activity" | "suggestions" | "comments" }) {
  const t = useT("shell");
  const icon: ShellIconName = kind === "comments" ? "chat" : kind === "activity" ? "aiActivity" : "sparkle";
  return (
    <Placeholder icon={icon} title={t(`assist.empty.${kind}.title`)} body={t(`assist.empty.${kind}.body`)}>
      {kind === "activity" && (
        <Link href="/ai/activity" className="mt-1 text-[13px] font-medium">
          {t("assist.allActivity")}
        </Link>
      )}
    </Placeholder>
  );
}

function useWide(): boolean {
  return useSyncExternalStore(
    (fn) => {
      const mq = window.matchMedia("(min-width: 1280px)");
      mq.addEventListener("change", fn);
      return () => mq.removeEventListener("change", fn);
    },
    () => window.matchMedia("(min-width: 1280px)").matches,
    () => true,
  );
}

export function AssistPanel() {
  const t = useT("shell");
  const shell = useShell();
  const { assistOpen, assistTab } = useShellState();
  const aiEnabled = useAiEnabled();
  const registered = useRegistered();
  const wide = useWide();
  const panel = useRef<HTMLElement>(null);

  const merged = [...DEFAULT_TABS.filter((d) => !registered.some((r) => r.id === d.id)).map((d) => ({ ...d, label: t(d.label) })), ...registered]
    .filter((x) => !x.ai || aiEnabled)
    .sort((a, b) => a.order - b.order);
  const current = merged.find((x) => x.id === assistTab) ?? merged[0];

  // Below 1280 px the panel covers the page: it is a moment, not a layout. It closes when the page changes and
  // never comes back on its own when the app opens (the remembered state is for the side-by-side panel).
  const pathname = usePathname();
  const shownOn = useRef<string | null>(null);
  useEffect(() => {
    if (!assistOpen || wide) {
      shownOn.current = null;
      return;
    }
    if (shownOn.current === null) shownOn.current = pathname;
    else if (shownOn.current !== pathname) shell.closeAssist();
  }, [assistOpen, wide, pathname, shell]);
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1280px)").matches) shell.closeAssist();
    // Mount only: a remembered open panel stays closed on smaller screens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!assistOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel.current?.contains(document.activeElement)) shell.closeAssist();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assistOpen, shell]);

  if (!assistOpen || !current) return null;
  const overlay = !wide;
  return (
    <>
      {overlay && <div aria-hidden="true" onClick={shell.closeAssist} className="fixed inset-0 z-[75] bg-scrim motion-safe:animate-fade max-shell:hidden" />}
      <aside
        ref={panel}
        aria-label={t("assist.title")}
        className={cn(
          "flex w-[400px] shrink-0 flex-col border-line bg-panel",
          overlay
            ? "fixed inset-y-0 end-0 z-[80] border-s shadow-[0_24px_64px_-16px_rgb(15_21_32/0.4)] motion-safe:animate-[sheet-in-right_240ms_var(--ease-out-expo)] max-shell:inset-0 max-shell:w-full max-shell:border-0"
            : "sticky top-14 h-[calc(var(--dvh)-64px)] rounded-panel border motion-safe:animate-[sheet-in-right_240ms_var(--ease-out-expo)]",
        )}
      >
        <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line ps-2 pe-1.5 max-shell:h-14 max-shell:pt-[env(safe-area-inset-top)]">
          <div role="tablist" aria-label={t("assist.title")} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
            {merged.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                id={`assist-tab-${x.id}`}
                aria-selected={x.id === current.id}
                aria-controls="assist-tabpanel"
                onClick={() => shell.openAssist(x.id)}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium transition-colors max-shell:h-11 pointer-coarse:h-11 [&[aria-selected=false]>svg]:hidden",
                  x.id === current.id ? "bg-hover text-ink" : "text-ink-4 hover:text-ink",
                )}
              >
                {x.ai ? <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral" /> : x.icon && <ShellIcon name={x.icon} size={13} />}
                {x.label}
                {!!x.count && <span className="rounded-full bg-action-tint px-1.5 text-[10.5px] tabular-nums text-action">{x.count}</span>}
              </button>
            ))}
          </div>
          <button type="button" onClick={shell.closeAssist} aria-label={t("assist.close")} className="flex size-8 shrink-0 items-center justify-center rounded-control text-ink-4 hover:bg-hover hover:text-ink max-shell:size-11 pointer-coarse:size-11">
            <ShellIcon name="close" size={15} />
          </button>
        </div>
        <div id="assist-tabpanel" role="tabpanel" aria-labelledby={`assist-tab-${current.id}`} className="shell-scroll min-h-0 flex-1 overflow-y-auto">
          {current.render()}
        </div>
      </aside>
    </>
  );
}
