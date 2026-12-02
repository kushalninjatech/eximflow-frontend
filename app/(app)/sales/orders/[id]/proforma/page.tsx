// PI-01 Proforma editor
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RecordPageSkeleton } from "@/components/patterns";
import { ProformaScreen } from "@/components/sales/orders/proforma-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.proforma") };
}

export default async function Page(props: PageProps<"/sales/orders/[id]/proforma">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<RecordPageSkeleton />}>
      <ProformaScreen id={id} />
    </Suspense>
  );
}
