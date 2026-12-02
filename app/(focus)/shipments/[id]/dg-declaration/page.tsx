import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { DgDeclarationScreen } from "@/components/shipment-ops/dg-screen";
import { normaliseRef } from "@/app/(app)/shipments/[id]/ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/dg-declaration">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipment-ops");
  return { title: `${t("dg.title")} · ${normaliseRef(id)}` };
}

/** SHP-20 DG declaration (focus layout). */
export default async function Page(props: PageProps<"/shipments/[id]/dg-declaration">) {
  const { id } = await props.params;
  return <DgDeclarationScreen refId={normaliseRef(id)} />;
}
