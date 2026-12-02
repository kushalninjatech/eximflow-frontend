import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RulePacksScreen } from "@/components/rule-packs/rule-packs-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.rule-packs.label") };
}

export default function Page() {
  return (
    <Suspense>
      <RulePacksScreen />
    </Suspense>
  );
}
