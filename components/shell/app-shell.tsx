"use client";

// SH-01 App shell / SH-02 phone navigation: the frame every (app) screen renders inside.
import "./shell.css";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAiQueryParam } from "./ai-state";
import { AssistPanel } from "./assist-panel";
import { CommandPalette } from "./command-palette";
import { SupportDrawer } from "./help-menu";
import { MobileNav, WorkspacesDrawer } from "./mobile-nav";
import { itemForPath, permissionForPath } from "./nav";
import { NotificationsDrawer } from "./notifications";
import { PwaRegistrar } from "./pwa";
import { ShellActions } from "./shell-actions";
import { ShellContextProvider, useShell } from "./shell-context";
import { pushRecent } from "./shell-state";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { useShortcutListener } from "./shortcuts";
import { Sidebar } from "./sidebar";
import { useSession } from "./standins/session";
import { NoAccess, WorkspaceSuspended } from "./states";
import { ConnectionBanner, SessionExpiryDialog } from "./system-banners";
import { TopBar } from "./top-bar";
import { useT } from "./i18n";

/** Routes a suspended workspace can still open (to fix billing or change your own settings). */
const SUSPENDED_OK = ["/settings/billing", "/settings/profile"];

function SkipLink() {
  const t = useT("shell");
  return (
    <a
      href="#main"
      className="fixed start-3 top-3 z-[200] -translate-y-20 rounded-control bg-ink px-3 py-2 text-[13px] font-medium text-on-ink shadow-lift transition-transform focus:translate-y-0 focus:text-on-ink"
    >
      {t("a11y.skip")}
    </a>
  );
}

/** Remember pages and named records for the palette's "Recent" section. */
function useRecents() {
  const pathname = usePathname();
  const { crumb } = useShell();
  useEffect(() => {
    const item = itemForPath(pathname);
    if (crumb) pushRecent({ href: pathname, label: crumb, kind: "record" });
    else if (item && item.href === pathname && !item.action) pushRecent({ href: pathname, label: item.id, labelKey: `nav.${item.id}`, kind: "page" });
  }, [pathname, crumb]);
}

function Guard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const session = useSession();
  const needed = permissionForPath(pathname);
  if (session.workspace.status === "suspended" && !SUSPENDED_OK.some((p) => pathname.startsWith(p))) return <WorkspaceSuspended />;
  if (needed && !session.can(needed)) return <NoAccess permission={needed} />;
  return <>{children}</>;
}

/** Signed out → /sign-in, keeping where the person was going. */
function useRequireSession() {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!session.signedIn) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [session.signedIn, router, pathname]);
  return session.signedIn;
}

function Chrome({ children }: { children: ReactNode }) {
  const shell = useShell();
  useShortcutListener();
  useAiQueryParam();
  useRecents();
  const signedIn = useRequireSession();
  return (
    <>
      <SkipLink />
      <ShellActions />
      <div className="flex min-h-dvh bg-canvas">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <ConnectionBanner />
          <div className="flex min-w-0 flex-1 items-start gap-2 shell:pb-2 shell:pe-2">
            <main
              id="main"
              tabIndex={-1}
              className="flex min-h-[calc(100dvh-56px)] min-w-0 flex-1 flex-col self-stretch bg-panel pb-[calc(64px+env(safe-area-inset-bottom))] outline-none shell:min-h-[calc(100dvh-64px)] shell:rounded-panel shell:border shell:border-line shell:pb-0 shell:shadow-raise"
            >
              {signedIn ? <Guard>{children}</Guard> : null}
            </main>
            <AssistPanel />
          </div>
        </div>
      </div>
      <MobileNav />
      {shell.surface === "palette" && <CommandPalette />}
      <NotificationsDrawer />
      <ShortcutsDialog />
      <SupportDrawer />
      <WorkspacesDrawer />
      <SessionExpiryDialog />
      <PwaRegistrar />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ShellContextProvider>
      <Chrome>{children}</Chrome>
    </ShellContextProvider>
  );
}
