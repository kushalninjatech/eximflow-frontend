import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns";
import { PriceListEditorScreen } from "@/components/products/price-lists/price-list-editor";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("products");
  return { title: t("pl.nounTitle") };
}

export default async function Page(props: PageProps<"/price-lists/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<RecordPageSkeleton />}>
      <PriceListEditorScreen id={id} />
    </Suspense>
  );
}
