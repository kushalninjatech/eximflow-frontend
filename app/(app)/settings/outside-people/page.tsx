// SET-06b Outside people (portal accounts) and partner upload review — no inventory id yet (module spec S)
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { OutsidePeopleScreen } from "@/components/portals/outside-people-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  return { title: t("people.title") };
}

export default function Page() {
  return <OutsidePeopleScreen />;
}
