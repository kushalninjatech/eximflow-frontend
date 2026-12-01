// POR-02 Partner portal: one shipment (POR-03 upload, POR-04 milestones)
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PortalShipmentScreen } from "@/components/portals/portal-shipment-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  return { title: t("portal.title"), robots: { index: false, follow: false } };
}

export default async function Page(props: PageProps<"/portal/shipments/[id]">) {
  const { id } = await props.params;
  return <PortalShipmentScreen id={decodeURIComponent(id)} />;
}
