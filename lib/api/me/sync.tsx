"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { setTenantId } from "@/lib/auth/token";
import { useSession } from "@/lib/auth/session-context";
import { LOCALE_COOKIE, isLocale, matchLocale } from "@/lib/i18n/config";
import { useLocale } from "@/lib/i18n/provider";
import { setLocaleContext } from "@/lib/locale-context";
import { readCookie } from "@/lib/theme/config";
import { useMe } from "./index";

/**
 * Applies /me to the app once it loads: the workspace the request layer sends (X-Tenant-Id), the user's and
 * workspace's time zones, the workspace's format locale and base currency, and — when the person set a
 * language in their profile and hasn't picked one in this browser — the UI language.
 */
export function MeSync() {
  const { status } = useSession();
  const me = useMe({ enabled: status === "signed-in" });
  const locale = useLocale();
  const router = useRouter();
  const switched = useRef(false);

  const data = me.data;
  useEffect(() => {
    if (!data) return;
    setTenantId(data.tenant.id);
    setLocaleContext({
      timeZone: data.timezone || data.tenant.timezone,
      workspaceTimeZone: data.tenant.timezone,
      formatLocale: data.tenant.locale,
      baseCurrency: data.tenant.base_currency,
    });
    const preferred = data.language ? matchLocale(data.language) : null;
    if (preferred && isLocale(preferred) && preferred !== locale && !readCookie(LOCALE_COOKIE) && !switched.current) {
      switched.current = true;
      document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(preferred)}; path=/; max-age=31536000; SameSite=Lax`;
      router.refresh();
    }
  }, [data, locale, router]);

  return null;
}
