import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { SchedulesScreen } from "@/components/reports/schedules-screen";
import { ListPageSkeleton } from "@/components/patterns";

// RPT-15 Scheduled reports (list) — the schedule dialog opens on any report with ?schedule=new
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("reports");
  return { title: t("schedule.list") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <SchedulesScreen />
    </Suspense>
  );
}
