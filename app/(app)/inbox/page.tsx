// INB-01 Inbox · INB-02 Thread (?thread=) · MSG-01 Composer (?compose=<type>:<id>) · INB-05 Log a call (?log=<type>:<id>)
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { InboxScreen } from "@/components/inbox/inbox-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("inbox");
  return { title: t("title") };
}

export default function Page() {
  return (
    <Suspense>
      <InboxScreen />
    </Suspense>
  );
}
