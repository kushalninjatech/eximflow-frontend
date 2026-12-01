// INV-02 Invoice record
import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoiceScreen } from "@/components/money/invoices/invoice-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("invoice.one") };
}

export default async function Page(props: PageProps<"/payments/invoices/[id]">) {
  const { id } = await props.params;
  return (
    <Suspense>
      <InvoiceScreen id={id} />
    </Suspense>
  );
}
