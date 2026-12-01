import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns/states/states";
import { BillRecord } from "@/components/bank/bill-record";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("lc");
  return { title: t("bank.record.title") };
}

// BNK-01 Bank submission record (BNK-03 discrepancies, BNK-04 acceptance)
export default async function Page(props: PageProps<"/bank-submissions/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<div className="p-6"><RecordPageSkeleton /></div>}>
      <BillRecord id={decodeURIComponent(id)} />
    </Suspense>
  );
}
