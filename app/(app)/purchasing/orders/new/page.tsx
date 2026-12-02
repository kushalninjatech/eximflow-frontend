import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/patterns";
import { NewPurchaseOrderScreen } from "@/components/purchasing/new-order";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("create.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <NewPurchaseOrderScreen />
    </Suspense>
  );
}
