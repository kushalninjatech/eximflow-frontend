// PAY-01 Payments overview
import type { Metadata } from "next";
import { Suspense } from "react";
import { OverviewScreen } from "@/components/money/overview/overview-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("overview.title") };
}

export default function Page() {
  return (
    <Suspense>
      <OverviewScreen />
    </Suspense>
  );
}
