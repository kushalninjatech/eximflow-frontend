import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns";
import { LotScreen } from "@/components/stock/lot-record";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("lot.nounTitle") };
}

export default async function Page(props: PageProps<"/stock/lots/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<RecordPageSkeleton />}>
      <LotScreen id={id} />
    </Suspense>
  );
}
