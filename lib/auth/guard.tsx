"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "@/lib/i18n/provider";
import { isPublicPath, signInUrl } from "./config";
import { useSession } from "./session-context";

/**
 * Client-side half of route protection (proxy.ts is the server half). Mounted once in app/providers.tsx; public
 * paths (sign-in, share links, portals) pass straight through. Elsewhere:
 * signed out → /sign-in?next=…; session expired (a 401) → a calm dialog that keeps the page behind it, so
 * nothing typed is lost until the person chooses to sign in again.
 */
export function SessionGuard({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const open = isPublicPath(pathname);

  useEffect(() => {
    if (!open && status === "signed-out") router.replace(signInUrl(pathname + window.location.search));
  }, [open, status, router, pathname]);

  if (open) return <>{children}</>;
  return (
    <>
      {status === "signed-out" ? null : children}
      {status === "expired" ? <SessionExpired next={pathname} /> : null}
    </>
  );
}

function SessionExpired({ next }: { next: string }) {
  const t = useT("auth");
  const { signOut } = useSession();
  const router = useRouter();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-scrim p-4 animate-fade sm:items-center" role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="session-expired-title"
        aria-describedby="session-expired-body"
        className="w-full max-w-[400px] rounded-panel border border-hairline bg-panel p-6 shadow-overlay animate-pop"
      >
        <h2 id="session-expired-title" className="m-0 text-heading text-ink">
          {t("session.expired")}
        </h2>
        <p id="session-expired-body" className="mt-1.5 mb-5 text-body text-ink-3">
          {t("session.expiredBody")}
        </p>
        <button
          ref={ref}
          type="button"
          onClick={async () => {
            await signOut();
            router.replace(signInUrl(next));
          }}
          className="press inline-flex h-11 w-full items-center justify-center rounded-control bg-ink px-4 text-body-strong text-on-ink hover:bg-navy sm:h-10"
        >
          {t("session.signInAgain")}
        </button>
      </div>
    </div>
  );
}
