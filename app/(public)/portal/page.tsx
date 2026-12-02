// POR-02 Partner portal: shipments · POR-05 Buyer portal · POR-06 Supplier portal (one route; the person's kind decides)
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PortalScreen } from "@/components/portals/portal-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  return { title: t("portal.title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return <PortalScreen />;
}
