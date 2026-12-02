// LIC-01 Licences
import type { Metadata } from "next";
import { Suspense } from "react";
import { LicencesScreen } from "@/components/money/licences/licences-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("licence.title") };
}

export default function Page() {
  return (
    <Suspense>
      <LicencesScreen />
    </Suspense>
  );
}
