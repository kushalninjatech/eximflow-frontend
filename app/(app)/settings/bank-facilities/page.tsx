import type { Metadata } from "next";
import { BankFacilitiesScreen } from "@/components/bank/facilities";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("lc");
  return { title: t("facilities.title") };
}

// BNK-05 Bank facilities
export default function Page() {
  return <BankFacilitiesScreen />;
}
