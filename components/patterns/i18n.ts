/**
 * Translator for the `patterns` namespace (messages/en/patterns.json), from F0 core's lib/i18n.
 *   const t = usePatternsT();  t("list.count", { count: 3 })
 */
import { makeTranslator, useT, type T } from "@/lib/i18n";

export type PatternsT = T<"patterns">;

/** The `patterns` translator for the current locale. */
export function usePatternsT(): PatternsT {
  return useT("patterns");
}

/** English translator for code outside React (fallback copy only; UI uses the hook). */
export const patternsT: PatternsT = makeTranslator("patterns");
