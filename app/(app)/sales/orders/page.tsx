// SO-01 Sales orders
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ListPageSkeleton } from "@/components/patterns";
import { SalesOrdersScreen } from "@/components/sales/orders/orders-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.orders") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <SalesOrdersScreen />
    </Suspense>
  );
}
