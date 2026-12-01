import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns/states/states";
import { CustomsJobScreen } from "@/components/customs/customs-job";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("customs");
  return { title: t("job.title") };
}

// CUS-02 Customs broker job
export default async function Page(props: PageProps<"/customs/jobs/[shipmentId]">) {
  const { shipmentId } = await props.params;
  return (
    <Suspense fallback={<div className="p-6"><RecordPageSkeleton /></div>}>
      <CustomsJobScreen shipmentId={decodeURIComponent(shipmentId)} />
    </Suspense>
  );
}
