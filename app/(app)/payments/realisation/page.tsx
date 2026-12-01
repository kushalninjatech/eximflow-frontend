// RLS-01 Realisation
import type { Metadata } from "next";
import { Suspense } from "react";
import { RealisationScreen } from "@/components/money/proceeds/realisation-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("realisation.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RealisationScreen />
    </Suspense>
  );
}
