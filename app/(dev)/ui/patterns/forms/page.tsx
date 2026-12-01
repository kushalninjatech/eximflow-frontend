import type { Metadata } from "next";
import { Suspense } from "react";
import { FormsDemo } from "@/components/patterns/demo/more-demos";

export const metadata: Metadata = { title: "PackForm · Patterns" };

export default function Page() {
  return (
    <Suspense>
      <FormsDemo />
    </Suspense>
  );
}
