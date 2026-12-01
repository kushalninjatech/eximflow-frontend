import type { Metadata } from "next";
import { PatternsIndex } from "@/components/patterns/demo/patterns-index";

export const metadata: Metadata = { title: "Patterns" };

export default function Page() {
  return <PatternsIndex />;
}
