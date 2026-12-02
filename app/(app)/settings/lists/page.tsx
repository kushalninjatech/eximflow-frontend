import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ListsScreen } from "@/components/settings/lists/lists-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.lists.label") };
}

export default function Page() {
  return <ListsScreen />;
}
