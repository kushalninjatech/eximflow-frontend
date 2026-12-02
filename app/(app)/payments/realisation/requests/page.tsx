// RLS-05 Extension and write-off requests
import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestsScreen } from "@/components/money/proceeds/requests-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("request.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RequestsScreen />
    </Suspense>
  );
}
