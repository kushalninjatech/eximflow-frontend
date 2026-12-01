import type { Metadata } from "next";
import { GridDemo } from "@/components/patterns/demo/grid-demo";

export const metadata: Metadata = { title: "Grid editor · Patterns" };

export default function Page() {
  return <GridDemo />;
}
