import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ConsistencyScreen } from "@/components/documents/consistency-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("consistency.titlePlain") };
}

export default async function Page(props: PageProps<"/shipments/[id]/consistency">) {
  const { id } = await props.params;
  return <ConsistencyScreen shipmentId={id} />;
}
