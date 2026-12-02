import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { reportKeyFromRoute } from "@/lib/api/reports/catalogue";
import { ReportViewer, ViewerSkeleton } from "@/components/reports/report-viewer";

// RPT-02…RPT-14: every report opens in the generic viewer; the dedicated routes (/reports/order-book,
// /reports/shipments, …) resolve here too through `reportKeyFromRoute`.
export async function generateMetadata(props: PageProps<"/reports/[key]">): Promise<Metadata> {
  const { key } = await props.params;
  const k = reportKeyFromRoute(key);
  const t = (await getT("reports")) as unknown as (key: string) => string;
  return { title: k ? t(`reports.${k}.title`) : t("catalogue.title") };
}

export default async function Page(props: PageProps<"/reports/[key]">) {
  const { key } = await props.params;
  const k = reportKeyFromRoute(key);
  if (!k) notFound();
  return (
    <Suspense fallback={<ViewerSkeleton reportKey={k} />}>
      <ReportViewer reportKey={k} />
    </Suspense>
  );
}
