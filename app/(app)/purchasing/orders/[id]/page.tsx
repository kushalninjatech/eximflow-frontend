import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns";
import { PurchaseOrderScreen } from "@/components/purchasing/order-record";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("record.nounTitle") };
}

export default async function Page(props: PageProps<"/purchasing/orders/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<RecordPageSkeleton />}>
      <PurchaseOrderScreen id={id} />
    </Suspense>
  );
}
