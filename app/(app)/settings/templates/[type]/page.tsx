import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { DOC_TYPE_ORDER, type DocType } from "@/lib/api/document-templates/logic";
import { TemplateEditorScreen } from "@/components/settings/templates/template-editor-screen";

const typeOf = (slug: string) => slug.toUpperCase().replace(/-/g, "_") as DocType;

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const t = await getT("settings");
  const type = typeOf((await params).type);
  return { title: DOC_TYPE_ORDER.includes(type) ? t(`templates.types.${type}`) : t("sections.templates.label") };
}

export default async function Page({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!DOC_TYPE_ORDER.includes(typeOf(type))) notFound();
  return (
    <Suspense>
      <TemplateEditorScreen type={type} />
    </Suspense>
  );
}
