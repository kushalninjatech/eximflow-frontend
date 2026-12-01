import type { Metadata } from "next";
import { PrintGalleryScreen } from "@/components/print/print-gallery-screen";

export const metadata: Metadata = { title: "Print layouts" };

/** Gallery of the twenty print layouts (PRN-01…PRN-20) with samples from many countries. */
export default function Page() {
  return <PrintGalleryScreen />;
}
