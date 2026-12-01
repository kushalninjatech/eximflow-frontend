/**
 * Translator for the `patterns` namespace (messages/en/patterns.json). ICU syntax, typed keys:
 *   const t = usePatternsT();  t("list.count", { count: 3 })
 *
 * F0-STANDIN: replace with `useT("patterns")` from @/lib/i18n once F0 core lands it. Until then this uses
 * next-intl's `createTranslator` over the English catalogue, so messages already use the final ICU format.
 */
import { createTranslator } from "next-intl";
import messages from "@/messages/en/patterns.json";

export type PatternsMessages = typeof messages;

const translator = createTranslator({ locale: "en", messages: { patterns: messages }, namespace: "patterns" });

export type PatternsT = typeof translator;

/** The `patterns` translator. A hook so the call sites don't change when the real `useT` (locale-aware) lands. */
export function usePatternsT(): PatternsT {
  return translator;
}

/** Same translator for non-React code (column factories, mappers). */
export const patternsT: PatternsT = translator;
