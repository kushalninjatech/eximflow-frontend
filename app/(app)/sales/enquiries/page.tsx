// ENQ-01 Enquiries
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ListPageSkeleton } from "@/components/patterns";
import { EnquiriesScreen } from "@/components/sales/enquiries/enquiries-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.enquiries") };
}

export default function Page() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <EnquiriesScreen />
    </Suspense>
  );
}
