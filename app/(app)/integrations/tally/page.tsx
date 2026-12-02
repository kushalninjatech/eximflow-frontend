import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TallyScreen } from "@/components/integrations/tally-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("data");
  return { title: t("tally.title") };
}

export default function Page() {
  return <TallyScreen />;
}
