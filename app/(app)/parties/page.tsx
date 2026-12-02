import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ListPageSkeleton } from "@/components/patterns";
import { PartiesScreen } from "@/components/parties/parties-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("parties");
  return { title: t("list.title") };
}

// PTY-01 Parties (PTY-02 opens with ?new=1)
export default function Page() {
  return (
    <Suspense fallback={<div className="px-4 py-5 md:px-6"><ListPageSkeleton /></div>}>
      <PartiesScreen />
    </Suspense>
  );
}
