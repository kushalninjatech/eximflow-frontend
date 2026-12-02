import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { OnboardingFallback, OnboardingScreen } from "@/components/onboarding/onboarding-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("onboarding");
  return { title: t("steps.company.short") };
}

export default function Page() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingScreen />
    </Suspense>
  );
}
