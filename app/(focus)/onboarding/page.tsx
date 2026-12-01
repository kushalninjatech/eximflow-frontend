import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingFallback, OnboardingScreen } from "@/components/onboarding/onboarding-screen";

export const metadata: Metadata = { title: "Set up your workspace" };

export default function Page() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingScreen />
    </Suspense>
  );
}
