import { getT } from "@/lib/i18n/server";
import type { ShellT } from "./i18n";

/** Server translator for the shell namespace (metadata, server components). */
export async function getShellT(): Promise<ShellT> {
  const t = await getT("shell");
  const fn = t as unknown as ShellT;
  return (key, values) => fn(key, values);
}
