import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxFallback, InboxScreen } from "@/components/inbox/inbox-screen";

export const metadata: Metadata = { title: "Inbox" };

export default function Page() {
  return (
    <Suspense fallback={<InboxFallback />}>
      <InboxScreen />
    </Suspense>
  );
}
