// QUO-01 Quotations
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ListPageSkeleton } from "@/components/patterns";
import { QuotationsScreen } from "@/components/sales/quotations/quotations-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.quotations") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <QuotationsScreen />
    </Suspense>
  );
}
