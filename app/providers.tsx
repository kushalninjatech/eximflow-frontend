"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { FindProvider } from "@/components/search/find";
import { ToastProvider } from "@/components/ui/toast";
import { makeQueryClient } from "@/lib/api/core/query-client";
import { I18nProvider } from "@/lib/i18n/provider";
import { enMessages, type Messages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";
import { ThemeProvider } from "@/lib/theme/provider";

/**
 * App-wide providers, outermost first: theme → i18n → query cache → toasts → find bar.
 * Session, /me and live updates mount inside the (app) and (focus) layouts (they need a signed-in user).
 */
export function Providers({ children, locale = "en", messages }: { children: ReactNode; locale?: Locale; messages?: Messages }) {
  const [client] = useState(makeQueryClient);
  return (
    <ThemeProvider>
      <I18nProvider locale={locale} messages={messages ?? enMessages}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <FindProvider>{children}</FindProvider>
          </ToastProvider>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
