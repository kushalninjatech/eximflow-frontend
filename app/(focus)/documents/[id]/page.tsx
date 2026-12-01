import type { Metadata } from "next";
import { DocumentReviewScreen } from "@/components/documents/document-review-screen";

export const metadata: Metadata = { title: "Document review" };

export default async function Page(props: PageProps<"/documents/[id]">) {
  const { id } = await props.params;
  return <DocumentReviewScreen id={id} />;
}
