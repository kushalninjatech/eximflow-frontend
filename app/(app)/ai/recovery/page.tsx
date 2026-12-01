import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RecoveryScreen } from "@/components/ai-assist/recovery/recovery-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("exceptions.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RecoveryScreen />
    </Suspense>
  );
}
