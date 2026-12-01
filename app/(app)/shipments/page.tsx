import type { Metadata } from "next";
import { Suspense } from "react";
import { ShipmentsScreen } from "@/components/shipments/shipments-screen";

export const metadata: Metadata = { title: "Shipments" };

export default function Page() {
  return (
    <Suspense>
      <ShipmentsScreen />
    </Suspense>
  );
}
