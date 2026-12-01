// RCP-01 Receipts
import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptsScreen } from "@/components/money/receipts/receipts-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("receipt.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ReceiptsScreen />
    </Suspense>
  );
}
