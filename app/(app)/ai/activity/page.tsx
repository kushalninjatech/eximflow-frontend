import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RunsScreen } from "@/components/ai-ops/activity/runs-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("runs.title") };
}

/** AI activity: every run, filterable by desk, job and outcome (plan §6.6). */
export default function Page() {
  return (
    <Suspense>
      <RunsScreen />
    </Suspense>
  );
}
