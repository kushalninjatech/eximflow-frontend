import type { Metadata } from "next";
import { Suspense } from "react";
import { PurserFallback, PurserScreen } from "@/components/purser/purser-screen";

export const metadata: Metadata = { title: "Purser" };

export default function Page() {
  return (
    <Suspense fallback={<PurserFallback />}>
      <PurserScreen />
    </Suspense>
  );
}
