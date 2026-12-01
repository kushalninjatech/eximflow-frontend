import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShipmentFileScreen } from "@/components/shipments/shipment-file";

/** Shipment refs look like EXP-0418 (or IMP-… for imports). Anything else is not a shipment. */
const REF = /^[A-Z]{3}-\d{3,6}$/;

function normalise(raw: string): string {
  return decodeURIComponent(raw).trim().toUpperCase();
}

export async function generateMetadata(props: PageProps<"/shipments/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  return { title: normalise(id) };
}

export default async function Page(props: PageProps<"/shipments/[id]">) {
  const { id } = await props.params;
  const ref = normalise(id);
  if (!REF.test(ref)) notFound();
  return <ShipmentFileScreen id={ref} />;
}
