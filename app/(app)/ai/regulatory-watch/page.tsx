import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RegulatoryWatchScreen } from "@/components/ai-assist/regulatory-watch/regulatory-watch-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("regwatch.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RegulatoryWatchScreen />
    </Suspense>
  );
}
