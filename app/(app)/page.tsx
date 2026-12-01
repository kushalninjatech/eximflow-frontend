import type { Metadata } from "next";
import { OperationsScreen } from "@/components/operations/operations-screen";

export const metadata: Metadata = { title: "Operations" };

export default function Page() {
  return <OperationsScreen />;
}
