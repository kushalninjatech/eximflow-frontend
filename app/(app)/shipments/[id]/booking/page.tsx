import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { BookingPage } from "@/components/shipment-ops/booking-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/booking">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipment-ops");
  return { title: `${t("booking.title")} · ${normaliseRef(id)}` };
}

/** SHP-03d Booking tab. The [id] layout has already rejected malformed refs with a 404. */
export default async function Page(props: PageProps<"/shipments/[id]/booking">) {
  const { id } = await props.params;
  return <BookingPage refId={normaliseRef(id)} />;
}
