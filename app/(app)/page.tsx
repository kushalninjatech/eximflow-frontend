// HOM-01 Operations home · HOM-02 Phone operations
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { HomeScreen } from "@/components/operations/home-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("title") };
}

export default function Page() {
  return <HomeScreen />;
}
