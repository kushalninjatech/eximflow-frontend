import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordPageSkeleton } from "@/components/patterns/states/states";
import { DeclarationRecord } from "@/components/customs/declaration-record";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("customs");
  return { title: t("form.declaration") };
}

// CUS-04 / CUS-06 / CUS-07 Declaration record
export default async function Page(props: PageProps<"/customs/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<div className="p-6"><RecordPageSkeleton /></div>}>
      <DeclarationRecord id={decodeURIComponent(id)} />
    </Suspense>
  );
}
