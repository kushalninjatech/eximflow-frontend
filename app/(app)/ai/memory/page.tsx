import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { MemoryScreen } from "@/components/ai-ops/memory/memory-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("memory.title") };
}

/** AI-07 Learned facts (plan §6.10). */
export default function Page() {
  return (
    <Suspense>
      <MemoryScreen />
    </Suspense>
  );
}
