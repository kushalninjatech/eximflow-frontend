import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { DocumentSetScreen } from "@/components/documents/set-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("sets.screen.title") };
}

export default async function Page(props: PageProps<"/document-sets/[id]">) {
  const { id } = await props.params;
  return <DocumentSetScreen id={id} />;
}
