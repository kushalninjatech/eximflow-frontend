import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/patterns";
import { ShipmentsScreen } from "@/components/shipments/list/shipments-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("shipments");
  return { title: t("list.title") };
}

// SHP-01 Shipments
export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ShipmentsScreen />
    </Suspense>
  );
}
