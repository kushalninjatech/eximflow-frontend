import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelsDemo } from "@/components/patterns/demo/more-demos";

export const metadata: Metadata = { title: "History, files, comments, tasks · Patterns" };

export default function Page() {
  return (
    <Suspense>
      <PanelsDemo />
    </Suspense>
  );
}
