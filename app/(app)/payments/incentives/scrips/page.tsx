// INC-03 Duty credit scrips
import type { Metadata } from "next";
import { Suspense } from "react";
import { ScripsScreen } from "@/components/money/incentives/scrips-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("scrip.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ScripsScreen />
    </Suspense>
  );
}
