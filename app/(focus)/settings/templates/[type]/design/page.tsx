import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { COMPOSE_TYPES } from "@/lib/api/documents/logic/status";
import { TemplateDesignerScreen } from "@/components/documents/template-designer";
import type { ComposeDocType } from "@/lib/api/documents/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("designer.titlePlain") };
}

export default async function Page(props: PageProps<"/settings/templates/[type]/design">) {
  const { type } = await props.params;
  const code = type.toUpperCase();
  if (!COMPOSE_TYPES.some((c) => c.type === code)) notFound();
  return <TemplateDesignerScreen type={code as ComposeDocType} />;
}
