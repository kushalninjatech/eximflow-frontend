import type { Metadata } from "next";
import { Suspense } from "react";
import { ListDemo } from "@/components/patterns/demo/list-demo";
import { ListPageSkeleton } from "@/components/patterns/states/states";

export const metadata: Metadata = { title: "List page · Patterns" };

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6"><ListPageSkeleton /></div>}>
      <ListDemo />
    </Suspense>
  );
}
