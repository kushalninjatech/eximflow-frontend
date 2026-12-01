// CMP-01 Compliance calendar
import type { Metadata } from "next";
import { Suspense } from "react";
import { ComplianceScreen } from "@/components/money/licences/compliance-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("compliance.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ComplianceScreen />
    </Suspense>
  );
}
