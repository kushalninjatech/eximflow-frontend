/**
 * Translate in the `ui` namespace (messages/en/ui.json) outside React, for server-safe primitives.
 * Components use `useUiT()` (lib/i18n useT("ui")). Keys may be dynamic (`phase.${p}`), so the type is loose.
 */
import { activeMessages } from "@/lib/i18n/messages";
import { makeTranslator } from "@/lib/i18n/translator";
import { getLocaleContext } from "@/lib/locale-context";
import type { Locale } from "@/lib/i18n/config";

export type UiValues = Record<string, string | number | Date | null | undefined>;
export type UiT = (key: string, values?: UiValues) => string;

let cache: { locale: string; messages: unknown; t: UiT } | null = null;

export const tUi: UiT = (key, values) => {
  const locale = (getLocaleContext().uiLocale as Locale) ?? "en";
  const messages = activeMessages();
  if (!cache || cache.locale !== locale || cache.messages !== messages) {
    cache = { locale, messages, t: makeTranslator("ui", locale, messages) as unknown as UiT };
  }
  return cache.t(key, values);
};
