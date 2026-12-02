import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ApprovalsScreen } from "@/components/ai-ops/approvals/approvals-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("approvals.title") };
}

/** AI-02 … AI-05: "Waiting for you". `?id=` opens one approval (AI-03), `?view=history` the decided ones. */
export default function Page() {
  return (
    <Suspense>
      <ApprovalsScreen />
    </Suspense>
  );
}
