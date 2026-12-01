import type { Metadata } from "next";
import { Suspense } from "react";
import { StatesDemo } from "@/components/patterns/demo/more-demos";

export const metadata: Metadata = { title: "System states · Patterns" };

export default function Page() {
  return (
    <Suspense>
      <StatesDemo />
    </Suspense>
  );
}
