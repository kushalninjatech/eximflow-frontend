import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { SkillsScreen } from "@/components/ai-assist/skills/skills-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("skills.title") };
}

export default function Page() {
  return (
    <Suspense>
      <SkillsScreen />
    </Suspense>
  );
}
