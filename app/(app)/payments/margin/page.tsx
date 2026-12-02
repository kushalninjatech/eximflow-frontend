// MRG-01 Shipment margin
import type { Metadata } from "next";
import { Suspense } from "react";
import { MarginScreen } from "@/components/money/margin/margin-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("margin.title") };
}

export default function Page() {
  return (
    <Suspense>
      <MarginScreen />
    </Suspense>
  );
}
