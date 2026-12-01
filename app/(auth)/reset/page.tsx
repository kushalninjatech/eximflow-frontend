// ACC-04
import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetScreen } from "@/components/shell/access/reset-screen";
import { getShellT } from "@/components/shell/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("access.meta.reset") };
}

export default function Page() {
  return (
    <Suspense>
      <ResetScreen />
    </Suspense>
  );
}
