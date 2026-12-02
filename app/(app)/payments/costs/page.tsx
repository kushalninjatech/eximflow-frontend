// CST-01 Costs and vendor bills
import type { Metadata } from "next";
import { Suspense } from "react";
import { CostsScreen } from "@/components/money/costs/costs-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("costs.title") };
}

export default function Page() {
  return (
    <Suspense>
      <CostsScreen />
    </Suspense>
  );
}
