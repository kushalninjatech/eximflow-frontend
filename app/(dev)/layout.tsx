import { notFound } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Internal routes (component catalogue, pattern demos). Not routed in production unless the build opts in with
 * NEXT_PUBLIC_SHOW_CATALOGUE=1 (NEXT_PUBLIC_DEV_CATALOGUE=1 is accepted too).
 */
export default function DevLayout({ children }: { children: ReactNode }) {
  const enabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_SHOW_CATALOGUE === "1" || process.env.NEXT_PUBLIC_DEV_CATALOGUE === "1";
  if (!enabled) notFound();
  return children;
}
