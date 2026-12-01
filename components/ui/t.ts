/**
 * Server-safe translate for the `ui` namespace (messages/en/ui.json). Components use `useUiT()`; server-safe
 * primitives (no "use client") call `tUi` directly.
 * F0-STANDIN: replace with lib/i18n (f0-core) once it lands; keep the same key paths.
 */
import messages from "@/messages/en/ui.json";
import { getLocaleContext } from "@/lib/locale-context";
import { formatIcu, type MessageValues } from "./lib/icu";

type Tree = { [k: string]: string | Tree };

function lookup(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split(".")) {
    if (!node || typeof node === "string") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

export type UiT = (key: string, values?: MessageValues) => string;

export const tUi: UiT = (key, values) => {
  const msg = lookup(messages as Tree, key);
  if (msg === undefined) {
    if (process.env.NODE_ENV !== "production") console.warn(`[i18n] missing ui.${key}`);
    return key;
  }
  return formatIcu(msg, values, getLocaleContext().uiLocale);
};
