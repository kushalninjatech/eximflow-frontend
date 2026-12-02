import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { DesksScreen } from "@/components/ai-ops/desks/desks-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("desks.title") };
}

/** Desks overview (plan §6.5). */
export default function Page() {
  return (
    <Suspense>
      <DesksScreen />
    </Suspense>
  );
}
