// PI-02 Proforma preview
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ProformaPreviewScreen } from "@/components/sales/orders/proforma-preview";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.proformaPreview") };
}

export default async function Page(props: PageProps<"/sales/orders/[id]/proforma/preview">) {
  const { id } = await props.params;
  return (
    <Suspense>
      <ProformaPreviewScreen id={id} />
    </Suspense>
  );
}
