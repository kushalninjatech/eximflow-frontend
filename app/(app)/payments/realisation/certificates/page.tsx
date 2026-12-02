// RLS-04 Realisation certificates
import type { Metadata } from "next";
import { Suspense } from "react";
import { CertificatesScreen } from "@/components/money/proceeds/certificates-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("proceeds");
  return { title: t("certificate.title") };
}

export default function Page() {
  return (
    <Suspense>
      <CertificatesScreen />
    </Suspense>
  );
}
