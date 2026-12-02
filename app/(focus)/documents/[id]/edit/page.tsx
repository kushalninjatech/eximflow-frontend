import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { DocumentEditorScreen } from "@/components/documents/document-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("editor.title") };
}

export default async function Page(props: PageProps<"/documents/[id]/edit">) {
  const { id } = await props.params;
  return <DocumentEditorScreen id={id} />;
}
