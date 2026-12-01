import type { Metadata } from "next";
import { Suspense } from "react";
import { PartiesScreen } from "@/components/parties/parties-screen";
import { PartiesFallback } from "@/components/parties/parties-fallback";

export const metadata: Metadata = { title: "Parties" };

export default function Page() {
  return (
    <Suspense fallback={<PartiesFallback />}>
      <PartiesScreen />
    </Suspense>
  );
}
