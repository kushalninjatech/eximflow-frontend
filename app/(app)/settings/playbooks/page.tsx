// TSK-03 Playbooks
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { PlaybooksScreen } from "@/components/tasks/playbooks-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("tasks");
  return { title: t("playbooks.title") };
}

export default function Page() {
  return (
    <Suspense>
      <PlaybooksScreen />
    </Suspense>
  );
}
