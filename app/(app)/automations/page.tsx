import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { AutomationsScreen } from "@/components/ai-ops/automations/automations-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("automations.title") };
}

/** AI-06 Automations (with AI-07 learned facts at the side and AI-13 readiness in a drawer: `?key=`). */
export default function Page() {
  return (
    <Suspense>
      <AutomationsScreen />
    </Suspense>
  );
}
