import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ReportsScreen, ReportsSkeleton } from "@/components/reports/reports-screen";

// RPT-01 Reports
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("reports");
  return { title: t("catalogue.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsScreen />
    </Suspense>
  );
}
