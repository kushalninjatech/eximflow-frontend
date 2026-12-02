// QUO-04 Quotation preview
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { QuotationPreviewScreen } from "@/components/sales/quotations/quotation-preview";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.quotationPreview") };
}

export default async function Page(props: PageProps<"/sales/quotations/[id]/preview">) {
  const { id } = await props.params;
  return (
    <Suspense>
      <QuotationPreviewScreen id={id} />
    </Suspense>
  );
}
