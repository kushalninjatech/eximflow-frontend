import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordDemo } from "@/components/patterns/demo/record-demo";
import { RecordPageSkeleton } from "@/components/patterns/states/states";

export const metadata: Metadata = { title: "Record page · Patterns" };

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6"><RecordPageSkeleton /></div>}>
      <RecordDemo />
    </Suspense>
  );
}
