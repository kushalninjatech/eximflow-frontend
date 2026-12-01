import type { Metadata } from "next";
import { ImportDemo } from "@/components/patterns/demo/import-demo";

export const metadata: Metadata = { title: "Import · Patterns" };

export default function Page() {
  return <ImportDemo />;
}
