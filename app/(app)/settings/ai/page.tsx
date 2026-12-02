import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { AiFeaturesScreen } from "@/components/ai-assist/ai-settings/ai-features-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("switches.title") };
}

export default function Page() {
  return (
    <Suspense>
      <AiFeaturesScreen />
    </Suspense>
  );
}
