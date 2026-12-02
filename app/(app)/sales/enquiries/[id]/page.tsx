// ENQ-03 Enquiry record (with ENQ-04, ENQ-05, ENQ-06)
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RecordPageSkeleton } from "@/components/patterns";
import { EnquiryScreen } from "@/components/sales/enquiries/enquiry-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("sales");
  return { title: t("titles.enquiries") };
}

export default async function Page(props: PageProps<"/sales/enquiries/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<RecordPageSkeleton />}>
      <EnquiryScreen id={id} />
    </Suspense>
  );
}
