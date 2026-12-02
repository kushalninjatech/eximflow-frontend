import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { AccuracyScreen } from "@/components/ai-ops/accuracy/accuracy-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("accuracy.title") };
}

/** AI-12 Accuracy and shadow mode (plan §6.7). */
export default function Page() {
  return (
    <Suspense>
      <AccuracyScreen />
    </Suspense>
  );
}
