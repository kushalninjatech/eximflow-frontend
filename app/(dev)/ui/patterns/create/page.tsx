import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateDemo } from "@/components/patterns/demo/more-demos";

export const metadata: Metadata = { title: "Create flows · Patterns" };

export default function Page() {
  return (
    <Suspense>
      <CreateDemo />
    </Suspense>
  );
}
