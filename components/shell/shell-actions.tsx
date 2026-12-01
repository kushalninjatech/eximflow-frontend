"use client";

/** The shell's own shortcuts and palette actions, registered once by AppShell / FocusShell. */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTheme } from "@/lib/theme";
import { useAiEnabled } from "./ai-state";
import { usePaletteAction } from "./palette-actions";
import { useShell } from "./shell-context";
import { patchShell } from "./shell-state";
import { resolvedCollapsed } from "./sidebar";
import { useShortcut } from "./shortcuts";
import { useSession as useAuth } from "@/lib/auth";
import { useShellSession as useSession } from "./session";
import { useT } from "./i18n";

const GO: { keys: string; href: string; id: string }[] = [
  { keys: "g h", href: "/", id: "operations" },
  { keys: "g t", href: "/tasks", id: "tasks" },
  { keys: "g i", href: "/inbox", id: "inbox" },
  { keys: "g s", href: "/shipments", id: "shipments" },
  { keys: "g d", href: "/documents", id: "documents" },
  { keys: "g p", href: "/parties", id: "parties" },
  { keys: "g m", href: "/payments", id: "payments" },
  { keys: "g a", href: "/approvals", id: "approvals" },
  { keys: "g ,", href: "/settings", id: "settingsHome" },
];

function GoShortcut({ keys, href, id }: { keys: string; href: string; id: string }) {
  const t = useT("shell");
  const router = useRouter();
  useShortcut({ id: `go-${id}`, keys, group: "navigation", label: t("shortcuts.goTo", { page: t(`nav.${id}`) }), run: () => router.push(href) });
  return null;
}

export function ShellActions({ focus = false }: { focus?: boolean }) {
  const t = useT("shell");
  const shell = useShell();
  const router = useRouter();
  const theme = useTheme();
  const session = useSession();
  const client = useQueryClient();
  const ai = useAiEnabled();
  const auth = useAuth();

  // ---- shortcuts ----
  useShortcut({ id: "palette", keys: "mod+k", group: "general", label: t("shortcuts.palette"), allowInInput: true, run: () => (shell.surface === "palette" ? shell.close() : shell.openPalette()) });
  useShortcut(ai ? { id: "assist", keys: "mod+j", group: "general", label: t("shortcuts.assist"), allowInInput: true, run: () => shell.toggleAssist("purser") } : null);
  useShortcut({ id: "shortcuts", keys: "?", group: "general", label: t("shortcuts.help"), run: () => shell.openShortcuts() });
  useShortcut({ id: "find", keys: "mod+f", group: "general", label: t("shortcuts.find") });
  useShortcut({ id: "notifications", keys: "shift+n", group: "general", label: t("shortcuts.notifications"), run: () => shell.openNotifications() });
  useShortcut({ id: "close", keys: "esc", group: "general", label: t("shortcuts.close") });
  // Listed only: screens implement these (lists, records, approvals).
  useShortcut({ id: "list-move", keys: "j", group: "lists", label: t("shortcuts.listNext") });
  useShortcut({ id: "list-up", keys: "k", group: "lists", label: t("shortcuts.listPrev") });
  useShortcut({ id: "list-open", keys: "enter", group: "lists", label: t("shortcuts.listOpen") });
  useShortcut({ id: "list-search", keys: "/", group: "lists", label: t("shortcuts.listSearch") });
  useShortcut({ id: "rec-edit", keys: "e", group: "records", label: t("shortcuts.recordEdit") });
  useShortcut({ id: "rec-save", keys: "mod+enter", group: "records", label: t("shortcuts.recordSave") });
  useShortcut({ id: "apr-approve", keys: "a", group: "approvals", label: t("shortcuts.approve") });
  useShortcut({ id: "apr-reject", keys: "r", group: "approvals", label: t("shortcuts.reject") });

  // ---- palette actions ----
  usePaletteAction({ id: "shell-new-shipment", label: t("actions.newShipment"), keywords: t("actions.newShipmentKw"), icon: "plus", run: () => router.push("/shipments?new=1") });
  usePaletteAction({
    id: "shell-theme",
    label: theme.resolvedTheme === "dark" ? t("actions.themeLight") : t("actions.themeDark"),
    keywords: t("actions.themeKw"),
    icon: theme.resolvedTheme === "dark" ? "sun" : "moon",
    run: () => theme.setTheme(theme.resolvedTheme === "dark" ? "light" : "dark"),
  });
  usePaletteAction({
    id: "shell-density",
    label: theme.density === "compact" ? t("actions.densityComfortable") : t("actions.densityCompact"),
    keywords: t("actions.densityKw"),
    icon: "rows",
    run: () => theme.setDensity(theme.density === "compact" ? "comfortable" : "compact"),
  });
  usePaletteAction(focus ? null : { id: "shell-sidebar", label: t("actions.sidebar"), icon: "sidebar", keys: "mod+\\", run: () => patchShell((s) => ({ sidebarCollapsed: !resolvedCollapsed(s.sidebarCollapsed) })) });
  usePaletteAction({ id: "shell-notifications", label: t("actions.notifications"), icon: "bell", keys: "shift+n", run: () => shell.openNotifications() });
  usePaletteAction({ id: "shell-shortcuts", label: t("actions.shortcuts"), icon: "keyboard", keys: "?", run: () => shell.openShortcuts() });
  usePaletteAction({ id: "shell-profile", label: t("actions.profile"), keywords: t("actions.profileKw"), icon: "user", run: () => router.push("/settings/profile") });
  usePaletteAction(session.workspaces.length > 1 ? { id: "shell-workspace", label: t("actions.workspace"), icon: "building", run: () => shell.open("workspaces") } : null);
  usePaletteAction({ id: "shell-assist", label: t("actions.assist"), icon: "sparkle", keys: "mod+j", ai: true, run: () => shell.openAssist("purser") });
  usePaletteAction({ id: "shell-support", label: t("actions.support"), icon: "mail", run: () => shell.open("support") });
  usePaletteAction({
    id: "shell-sign-out",
    label: t("actions.signOut"),
    icon: "signOut",
    run: () => {
      void auth.signOut();
      client.clear();
      router.push("/sign-in?signedOut=1");
    },
  });

  return focus ? null : (
    <>
      {GO.map((g) => (
        <GoShortcut key={g.id} {...g} />
      ))}
    </>
  );
}
