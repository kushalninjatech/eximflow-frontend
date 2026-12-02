import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RecordPageSkeleton } from "@/components/patterns";
import { PartyRecordScreen } from "@/components/parties/party-record";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("parties");
  return { title: t("record.metaTitle") };
}

// PTY-03 Party record (tabs PTY-03a…k in ?tab=, PTY-12 in the rail)
export default async function Page(props: PageProps<"/parties/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense fallback={<div className="px-4 py-5 md:px-6"><RecordPageSkeleton /></div>}>
      <PartyRecordScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
