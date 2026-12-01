"use client";

// SH-02 Phone navigation (< 900 px): bottom tabs Home, Tasks, Shipments, Inbox, More (a sheet with every page).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useAiEnabled } from "./ai-state";
import { Badge } from "./sidebar";
import { Drawer } from "./drawer";
import { MOBILE_TABS, currentItemId, isActive, visibleNav, type NavItem } from "./nav";
import { ShellIcon } from "./nav-icons";
import { useShell } from "./shell-context";
import { useShellSession as useSession } from "./session";
import { useCounts } from "./use-counts";
import { WorkspaceList } from "./workspace-switcher";
import { useT } from "./i18n";

function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT("shell");
  const pathname = usePathname();
  const session = useSession();
  const shell = useShell();
  const aiEnabled = useAiEnabled();
  const counts = useCounts();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const current = currentItemId(pathname);
  const groups = visibleNav({ can: session.can, aiEnabled });
  const row = (item: NavItem) => {
    const n = item.count ? counts[item.count] : undefined;
    const cls = cn(
      "flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-control px-3 text-start text-[14.5px] [&>span:nth-child(2)]:truncate",
      current === item.id ? "bg-action-tint font-medium text-ink" : "text-ink-2 active:bg-hover",
    );
    const body = (
      <>
        <ShellIcon name={item.icon} size={18} className={item.ai ? "text-ai-blue" : "text-ink-3"} />
        <span className="flex-1">{t(`nav.${item.id}`)}</span>
        {n !== undefined && <Badge n={n} urgent={item.urgent} />}
      </>
    );
    return item.action === "notifications" ? (
      <button type="button" className={cls} onClick={() => (onClose(), shell.openNotifications())}>
        {body}
      </button>
    ) : (
      <Link href={item.href} onClick={onClose} aria-current={current === item.id ? "page" : undefined} className={cls}>
        {body}
      </Link>
    );
  };
  return (
    <Drawer open={open} onClose={onClose} title={t("mobile.allPages")}>
      <div className="flex flex-col gap-1 px-2 pb-4 pt-1">
        {aiEnabled && (
          <button
            type="button"
            onClick={() => (onClose(), shell.openAssist("purser"))}
            className="mx-1 mb-1 mt-2 flex min-h-12 items-center gap-3 rounded-card border border-line bg-subtle px-3 text-start text-[15px] font-medium text-ink"
          >
            <span aria-hidden="true" className="size-5 rounded-[6px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral" />
            {t("topbar.askPurser")}
          </button>
        )}
        {groups.map((g) =>
          g.id === "settings" ? (
            <section key={g.id} className="mt-2 border-t border-line pt-2">
              <button type="button" onClick={() => setSettingsOpen((o) => !o)} aria-expanded={settingsOpen} className="flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-start text-[15px] text-ink-2">
                <ShellIcon name="settings" size={18} className="text-ink-3" />
                <span className="flex-1">{t("nav.group.settings")}</span>
                <ShellIcon name="chevronDown" size={16} className={cn("text-ink-4 transition-transform", !settingsOpen && "-rotate-90 rtl:rotate-90")} />
              </button>
              {settingsOpen && <div className="ms-6 flex flex-col border-s border-line ps-1">{g.items.map((i) => <div key={i.id}>{row(i)}</div>)}</div>}
            </section>
          ) : (
            <section key={g.id} aria-labelledby={`more-${g.id}`}>
              <h3 id={`more-${g.id}`} className="m-0 flex items-center gap-1.5 px-3 pb-1 pt-3 text-[12px] font-medium text-ink-4">
                {g.ai && <span aria-hidden="true" className="size-2 rounded-[3px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral" />}
                {t(`nav.group.${g.id}`)}
              </h3>
              <div className="grid grid-cols-2 gap-1 min-[600px]:grid-cols-3">
                {g.items.map((i) => (
                  <div key={i.id} className="min-w-0">
                    {row(i)}
                  </div>
                ))}
              </div>
            </section>
          ),
        )}
      </div>
    </Drawer>
  );
}

export function MobileNav() {
  const t = useT("shell");
  const pathname = usePathname();
  const counts = useCounts();
  const [more, setMore] = useState(false);
  const anyTab = MOBILE_TABS.some((tab) => isActive(pathname, tab));
  return (
    <>
      <nav
        aria-label={t("mobile.tabs")}
        className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-panel/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 shell:hidden"
      >
        <ul className="m-0 grid h-16 list-none grid-cols-5 p-0">
          {MOBILE_TABS.map((item) => {
            const active = isActive(pathname, item);
            const n = item.count ? (counts[item.count] ?? 0) : 0;
            return (
              <li key={item.id} className="flex">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors", active ? "text-action" : "text-ink-4 active:text-ink")}
                >
                  <span className="relative">
                    <ShellIcon name={item.icon} size={22} strokeWidth={active ? 2 : 1.8} />
                    {n > 0 && (
                      <span className="absolute -end-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[9.5px] font-semibold tabular-nums text-on-action ring-2 ring-panel">
                        {n > 9 ? "9+" : n}
                        <span className="sr-only"> {t("nav.waiting", { count: n })}</span>
                      </span>
                    )}
                  </span>
                  {t(`nav.${item.id}`)}
                </Link>
              </li>
            );
          })}
          <li className="flex">
            <button
              type="button"
              onClick={() => setMore(true)}
              aria-haspopup="dialog"
              aria-expanded={more}
              className={cn("flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium", !anyTab ? "text-action" : "text-ink-4")}
            >
              <ShellIcon name="menu" size={22} />
              {t("nav.tabMore")}
            </button>
          </li>
        </ul>
      </nav>
      <MoreSheet open={more} onClose={() => setMore(false)} />
    </>
  );
}

/** Workspace list as a sheet (phone top bar, user menu). */
export function WorkspacesDrawer() {
  const t = useT("shell");
  const shell = useShell();
  return (
    <Drawer open={shell.surface === "workspaces"} onClose={shell.close} title={t("workspace.switch")}>
      <div className="px-1 pb-3">
        <WorkspaceList onDone={shell.close} />
      </div>
    </Drawer>
  );
}
