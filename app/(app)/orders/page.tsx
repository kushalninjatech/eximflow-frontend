import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersScreen } from "@/components/orders/orders-screen";
import { OrdersFallback } from "@/components/orders/orders-fallback";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return (
    <Suspense fallback={<OrdersFallback />}>
      <OrdersScreen />
    </Suspense>
  );
}
