import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TabPlaceholder } from "@/components/shipments/tabs/placeholder";
import { normaliseRef } from "../ref";

// SHP-03d Booking: ship-ops replaces this page with the real tab (namespace shipment-ops). The record frame,
// header and tab bar around it are ship-core's (app/(app)/shipments/[id]/layout.tsx).
export async function generateMetadata(props: PageProps<"/shipments/[id]/booking">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.booking")}` };
}

export default function Page() {
  return <TabPlaceholder tab="booking" />;
}
