"use client";

/**
 * `const t = useUiT(); t("dialog.close")` — the `ui` namespace for every primitive here.
 * F0-STANDIN: replace with useT("ui") from lib/i18n (f0-core) once it lands; keep the same key paths.
 */
import { useCallback } from "react";
import { tUi, type UiT } from "./t";

export type { UiT };
export { tUi };

export function useUiT(): UiT {
  return useCallback<UiT>((key, values) => tUi(key, values), []);
}
