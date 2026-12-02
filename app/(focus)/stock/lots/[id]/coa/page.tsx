import type { Metadata } from "next";
import { CoaScreen } from "@/components/stock/coa-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("purchasing");
  return { title: t("coaScreen.titleLoading") };
}

export default async function Page(props: PageProps<"/stock/lots/[id]/coa">) {
  const { id } = await props.params;
  return <CoaScreen id={id} />;
}
