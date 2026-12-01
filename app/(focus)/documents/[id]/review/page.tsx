import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getApiMode } from "@/lib/api/core/config";
import { resolveLegacyDocumentId } from "@/lib/api/documents/legacy-aliases";
import { DocumentReviewScreen } from "@/components/documents/review-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("documents");
  return { title: t("review.title") };
}

export default async function Page(props: PageProps<"/documents/[id]/review">) {
  const { id } = await props.params;
  const legacy = getApiMode() === "mock" ? resolveLegacyDocumentId(id) : null;
  if (legacy) redirect(`/documents/${legacy}/review`);
  return <DocumentReviewScreen id={id} />;
}
