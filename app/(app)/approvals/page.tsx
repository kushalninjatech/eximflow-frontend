import type { Metadata } from "next";
import { Suspense } from "react";
import { ApprovalsScreen } from "@/components/approvals/approvals-screen";
import { PageHeader } from "@/components/shell/panel";
import { Skeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Approvals" };

export default function Page() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Approvals" />
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        </>
      }
    >
      <ApprovalsScreen />
    </Suspense>
  );
}
