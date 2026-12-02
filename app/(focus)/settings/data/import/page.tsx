import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { ImportScreen } from "@/components/data/import-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("data");
  return { title: t("importButton") };
}

export default function Page() {
  return (
    <Suspense>
      <ImportScreen />
    </Suspense>
  );
}
