// HOM-03 Activity feed
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ActivityScreen } from "@/components/operations/activity-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("activityPage.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ActivityScreen />
    </Suspense>
  );
}
