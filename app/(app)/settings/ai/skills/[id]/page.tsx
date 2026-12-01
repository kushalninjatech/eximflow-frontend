import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { SkillScreen } from "@/components/ai-assist/skills/skill-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purser");
  return { title: t("skills.title") };
}

export default async function Page({ params }: PageProps<"/settings/ai/skills/[id]">) {
  const { id } = await params;
  return (
    <Suspense>
      <SkillScreen id={id} />
    </Suspense>
  );
}
