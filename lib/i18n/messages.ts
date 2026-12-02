import en from "@/messages/en";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { pseudoMessages } from "./pseudo";

/** The shape of every catalogue: English is the source of truth for keys. */
export type Messages = typeof en;
export type MessageTree = { [key: string]: string | MessageTree };

export const enMessages: Messages = en;

/**
 * Catalogues per locale beyond English. Each entry loads `messages/<locale>/index.ts` lazily once that
 * locale ships (wave F8). Missing keys fall back to English, key by key.
 */
const catalogues: Partial<Record<Locale, () => Promise<{ default: Partial<Record<keyof Messages, MessageTree>> }>>> = {
  es: () => import("@/messages/es"),
  fr: () => import("@/messages/fr"),
  ar: () => import("@/messages/ar"),
};

/** Deep-merges `over` onto `base` (strings in `over` win; missing keys keep English). */
export function mergeMessages<T extends MessageTree>(base: T, over: MessageTree | undefined): T {
  if (!over) return base;
  const out: MessageTree = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = base[k];
    if (typeof v === "string") out[k] = v;
    else if (b && typeof b === "object") out[k] = mergeMessages(b, v);
    else out[k] = v;
  }
  return out as T;
}

let pseudoCache: Messages | null = null;

/** All namespaces for a locale, with English fallback. */
export async function loadMessages(locale: Locale): Promise<Messages> {
  if (locale === DEFAULT_LOCALE || locale === "ar-XB") return enMessages;
  if (locale === "en-XA") return (pseudoCache ??= pseudoMessages(enMessages as unknown as MessageTree) as unknown as Messages);
  const load = catalogues[locale];
  if (!load) return enMessages;
  try {
    const mod = await load();
    return mergeMessages(enMessages as unknown as MessageTree, mod.default as MessageTree) as unknown as Messages;
  } catch {
    return enMessages;
  }
}

/** Synchronous variant for locales that need no loading (English, pseudo-locales). */
export function messagesSync(locale: Locale): Messages | null {
  if (locale === DEFAULT_LOCALE || locale === "ar-XB") return enMessages;
  if (locale === "en-XA") return (pseudoCache ??= pseudoMessages(enMessages as unknown as MessageTree) as unknown as Messages);
  return catalogues[locale] ? null : enMessages;
}

let active: Messages = enMessages;

/** The catalogue the UI is showing now (set by I18nProvider) — for non-React code such as lib/format.ts. */
export function activeMessages(): Messages {
  return active;
}
export function setActiveMessages(m: Messages): void {
  active = m;
}
