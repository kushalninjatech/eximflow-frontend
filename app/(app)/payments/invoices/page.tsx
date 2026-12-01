// INV-01 Invoices
import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoicesScreen } from "@/components/money/invoices/invoices-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("invoice.title") };
}

export default function Page() {
  return (
    <Suspense>
      <InvoicesScreen />
    </Suspense>
  );
}
