import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { DashboardsScreen } from "@/components/reports/dashboards-screen";
import { ListPageSkeleton } from "@/components/patterns";

// Dashboards (group O): every dashboard the person can open, team and personal
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("reports");
  return { title: t("dashboard.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <DashboardsScreen />
    </Suspense>
  );
}
