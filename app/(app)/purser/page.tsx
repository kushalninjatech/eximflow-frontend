import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { PurserFallback, PurserScreen } from "@/components/purser/purser-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("page.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<PurserFallback />}>
      <PurserScreen />
    </Suspense>
  );
}
