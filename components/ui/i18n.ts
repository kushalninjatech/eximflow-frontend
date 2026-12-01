"use client";

/** `const t = useUiT(); t("dialog.close")` — lib/i18n `useT("ui")` with a loose key type for dynamic keys. */
import { useT } from "@/lib/i18n";
import type { UiT } from "./t";

export type { UiT };
export { tUi } from "./t";

export function useUiT(): UiT {
  return useT("ui") as unknown as UiT;
}
