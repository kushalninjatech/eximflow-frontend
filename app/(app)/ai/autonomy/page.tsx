import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { AutonomyScreen } from "@/components/ai-ops/autonomy/autonomy-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("autonomy.title") };
}

/** Autonomy matrix, the Never-automatic list and earned-autonomy proposals (plan §6.8). */
export default function Page() {
  return (
    <Suspense>
      <AutonomyScreen />
    </Suspense>
  );
}
