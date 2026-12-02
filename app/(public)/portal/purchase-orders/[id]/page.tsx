// POR-06 Supplier portal: one purchase order
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PortalPoScreen } from "@/components/portals/portal-po-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  return { title: t("portal.title"), robots: { index: false, follow: false } };
}

export default async function Page(props: PageProps<"/portal/purchase-orders/[id]">) {
  const { id } = await props.params;
  return <PortalPoScreen id={decodeURIComponent(id)} />;
}
