import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { LocationsScreen } from "@/components/settings/locations/locations-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.locations.label") };
}

export default function Page() {
  return <LocationsScreen />;
}
