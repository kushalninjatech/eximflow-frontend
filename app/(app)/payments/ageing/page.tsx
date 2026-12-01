// AGE-01 Receivables ageing
import type { Metadata } from "next";
import { Suspense } from "react";
import { AgeingScreen } from "@/components/money/ageing/ageing-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("ageing.title") };
}

export default function Page() {
  return (
    <Suspense>
      <AgeingScreen />
    </Suspense>
  );
}
