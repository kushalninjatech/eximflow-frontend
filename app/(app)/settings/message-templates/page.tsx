// MSG-02 Message templates
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { TemplatesScreen } from "@/components/messages/templates-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("inbox");
  return { title: t("templates.title") };
}

export default function Page() {
  return (
    <Suspense>
      <TemplatesScreen />
    </Suspense>
  );
}
