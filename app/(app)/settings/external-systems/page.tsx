import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ExternalSystemsScreen } from "@/components/ai-assist/external-systems/external-systems-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("external.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ExternalSystemsScreen />
    </Suspense>
  );
}
