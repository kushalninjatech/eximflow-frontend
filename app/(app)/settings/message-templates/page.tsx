import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { MessageTemplatesScreen } from "@/components/settings/message-templates/message-templates-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.message-templates.label") };
}

export default function Page() {
  return <MessageTemplatesScreen />;
}
