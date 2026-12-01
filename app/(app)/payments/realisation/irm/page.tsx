// RLS-02 Inward remittances
import type { Metadata } from "next";
import { Suspense } from "react";
import { RemittancesScreen } from "@/components/money/proceeds/remittances-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("remittance.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RemittancesScreen />
    </Suspense>
  );
}
