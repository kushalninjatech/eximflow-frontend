// SHP-21 Share links
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ShareLinksScreen } from "@/components/portals/share-links-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  return { title: t("share.listTitle") };
}

export default function Page() {
  return <ShareLinksScreen />;
}
