import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/patterns";
import { GoodsReceiptsScreen } from "@/components/stock/receipts-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("grnList.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <GoodsReceiptsScreen />
    </Suspense>
  );
}
