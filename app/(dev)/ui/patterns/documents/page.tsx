import type { Metadata } from "next";
import { Suspense } from "react";
import { DocumentsDemo } from "@/components/patterns/demo/documents-demo";

export const metadata: Metadata = { title: "Document surfaces · Patterns" };

export default function Page() {
  return (
    <Suspense>
      <DocumentsDemo />
    </Suspense>
  );
}
