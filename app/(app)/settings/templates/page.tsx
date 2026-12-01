import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TemplatesScreen } from "@/components/documents/templates-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("templates.title") };
}

export default function Page() {
  return <TemplatesScreen />;
}
