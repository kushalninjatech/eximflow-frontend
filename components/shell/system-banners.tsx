"use client";

/**
 * ST-05 Offline / reconnecting banner, and the session-expiry dialog that keeps unsaved work.
 *
 * Forms register what they would lose so the dialog can promise to keep it (and a copy lands in
 * sessionStorage in case the tab is closed):  useUnsavedWork("quote-QT-26-118", dirty ? draft : null)
 */
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { onSessionExpired } from "@/lib/auth/token";
import { useToast } from "@/components/ui/toast";
import { ShellIcon } from "./nav-icons";
import { signInDemo, useSession } from "./standins/session";
import { useT } from "./i18n";

// ---------- connection ----------

function subscribeOnline(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/** "You're offline" while the connection is down, "Reconnecting…" for a moment after it returns. */
export function ConnectionBanner() {
  const t = useT("shell");
  const online = useOnline();
  const toast = useToast();
  const [phase, setPhase] = useState<"ok" | "offline" | "reconnecting">("ok");
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      const id = window.setTimeout(() => setPhase("offline"), 0);
      return () => window.clearTimeout(id);
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    const a = window.setTimeout(() => setPhase("reconnecting"), 0);
    const b = window.setTimeout(() => {
      setPhase("ok");
      toast(t("connection.back"));
    }, 1200);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [online, toast, t]);

  if (phase === "ok") return null;
  const offline = phase === "offline";
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "sticky top-14 z-[35] flex items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium motion-safe:animate-[banner-in_220ms_var(--ease-out-expo)] max-shell:top-[calc(56px+env(safe-area-inset-top))]",
        offline ? "bg-warn-tint text-warn-ink shadow-[inset_0_-1px_0_var(--color-warn-line)]" : "bg-action-tint text-action shadow-[inset_0_-1px_0_var(--color-action-line)]",
      )}
    >
      {offline ? <ShellIcon name="wifiOff" size={14} /> : <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      <span>{offline ? t("connection.offline") : t("connection.reconnecting")}</span>
    </div>
  );
}

// ---------- unsaved work ----------

const drafts = new Map<string, unknown>();
const DRAFTS_KEY = "ef.drafts";

/** Register a draft that must survive a session expiry (null = nothing unsaved). */
export function useUnsavedWork(id: string, value: unknown | null): void {
  useEffect(() => {
    if (value === null || value === undefined) drafts.delete(id);
    else drafts.set(id, value);
    return () => {
      drafts.delete(id);
    };
  }, [id, value]);
}

/** A draft saved when the session ended, if any (read it once when the form mounts again). */
export function takeSavedDraft<T>(id: string): T | null {
  try {
    const all = JSON.parse(window.sessionStorage.getItem(DRAFTS_KEY) ?? "{}") as Record<string, T>;
    const v = all[id] ?? null;
    if (v !== null) {
      delete all[id];
      window.sessionStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
    }
    return v;
  } catch {
    return null;
  }
}

function persistDrafts(): number {
  try {
    const prev = JSON.parse(window.sessionStorage.getItem(DRAFTS_KEY) ?? "{}") as Record<string, unknown>;
    window.sessionStorage.setItem(DRAFTS_KEY, JSON.stringify({ ...prev, ...Object.fromEntries(drafts) }));
  } catch {
    // storage blocked: the drafts stay in memory on this page
  }
  return drafts.size;
}

/** The session ended (401 from any call): a dialog over the page, which stays mounted so nothing typed is lost. */
export function SessionExpiryDialog() {
  const t = useT("shell");
  const session = useSession();
  const toast = useToast();
  const [kept, setKept] = useState<number | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const show = () => setKept(persistDrafts());
    const off = onSessionExpired(show);
    window.addEventListener("ef:session-expired", show);
    return () => {
      off();
      window.removeEventListener("ef:session-expired", show);
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (kept !== null && !d.open) d.showModal();
    if (kept === null && d.open) d.close();
  }, [kept]);

  const signInAgain = () => {
    // Demo: re-issue the same session. With Clerk this opens the hosted sign-in in a popup and resumes here.
    signInDemo(session.user.subject, session.workspace.id);
    setKept(null);
    toast(t("session.resumed"));
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="session-title"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(440px,calc(100vw-24px))] rounded-panel border border-line bg-panel p-0 text-ink shadow-lift backdrop:bg-scrim backdrop:backdrop-blur-[2px]"
    >
      {kept !== null && (
        <div className="flex flex-col gap-4 p-6">
          <span className="flex size-10 items-center justify-center rounded-[12px] bg-warn-tint text-warn-ink ring-1 ring-inset ring-warn-line">
            <ShellIcon name="lock" size={18} />
          </span>
          <div>
            <h2 id="session-title" className="m-0 text-[17px] font-semibold">
              {t("session.title")}
            </h2>
            <p className="m-0 mt-1.5 text-[13.5px] leading-[20px] text-ink-3">{kept > 0 ? t("session.bodyKept", { count: kept }) : t("session.body")}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Link href="/sign-in?signedOut=1" className="press inline-flex h-9 items-center rounded-[9px] px-3.5 text-[13.5px] font-medium text-ink-3 hover:bg-hover hover:text-ink max-md:h-11">
              {t("session.signOut")}
            </Link>
            <button type="button" autoFocus onClick={signInAgain} className="press inline-flex h-9 items-center rounded-[9px] bg-ink px-4 text-[13.5px] font-medium text-on-ink hover:bg-navy max-md:h-11">
              {t("session.signIn", { name: session.user.name })}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
