import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { DataScreen } from "@/components/data/data-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("data");
  return { title: t("title") };
}

export default function Page() {
  return <DataScreen />;
}
