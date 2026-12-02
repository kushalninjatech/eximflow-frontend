import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { DashboardScreen, DashboardSkeleton } from "@/components/reports/dashboard-screen";

// Dashboard (owner dashboard, Build Map #171) — group O
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("reports");
  return { title: t("dashboard.title") };
}

export default async function Page(props: PageProps<"/reports/dashboards/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardScreen id={id} />
    </Suspense>
  );
}
