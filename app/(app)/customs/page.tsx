import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/patterns/states/states";
import { DeclarationsRegister } from "@/components/customs/declarations-register";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("customs");
  return { title: t("register.title") };
}

// CUS-01 Customs declarations
export default function Page() {
  return (
    <Suspense fallback={<div className="p-6"><ListPageSkeleton /></div>}>
      <DeclarationsRegister />
    </Suspense>
  );
}
