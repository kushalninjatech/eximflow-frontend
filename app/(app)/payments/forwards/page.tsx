// FX-02 Forward contracts
import type { Metadata } from "next";
import { Suspense } from "react";
import { ForwardsScreen } from "@/components/money/forwards/forwards-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("forward.title") };
}

export default function Page() {
  return (
    <Suspense>
      <ForwardsScreen />
    </Suspense>
  );
}
