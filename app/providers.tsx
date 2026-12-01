"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { FindProvider } from "@/components/search/find";
import { ToastProvider } from "@/components/ui/toast";
import { makeQueryClient } from "@/lib/api/core/query-client";
import { MeSync } from "@/lib/api/me/sync";
import { StreamProvider } from "@/lib/api/stream/provider";
import { AuthProvider } from "@/lib/auth/provider";
import { SessionGuard } from "@/lib/auth/guard";
import { I18nProvider } from "@/lib/i18n/provider";
import { enMessages, type Messages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";
import { ThemeProvider } from "@/lib/theme/provider";

/**
 * App-wide providers, outermost first: theme → i18n → query cache → session (demo or Clerk) → toasts →
 * live updates → find bar. MeSync applies /me (workspace, zones, language) once signed in; SessionGuard sends
 * signed-out visitors of protected paths to /sign-in and handles expiry.
 */
export function Providers({ children, locale = "en", messages }: { children: ReactNode; locale?: Locale; messages?: Messages }) {
  const [client] = useState(makeQueryClient);
  return (
    <ThemeProvider>
      <I18nProvider locale={locale} messages={messages ?? enMessages}>
        <QueryClientProvider client={client}>
          <AuthProvider>
            <MeSync />
            <ToastProvider>
              <StreamProvider>
                <FindProvider>
                  <SessionGuard>{children}</SessionGuard>
                </FindProvider>
              </StreamProvider>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
