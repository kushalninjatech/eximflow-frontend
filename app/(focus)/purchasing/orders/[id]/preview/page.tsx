import type { Metadata } from "next";
import { PurchaseOrderPreviewScreen } from "@/components/purchasing/po-preview";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("preview.titleLoading") };
}

export default async function Page(props: PageProps<"/purchasing/orders/[id]/preview">) {
  const { id } = await props.params;
  return <PurchaseOrderPreviewScreen id={id} />;
}
