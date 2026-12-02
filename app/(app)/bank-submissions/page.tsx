import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/patterns/states/states";
import { BankRegister } from "@/components/bank/bank-register";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("lc");
  return { title: t("bank.register.title") };
}

// BNK-01 Bank submissions (BNK-02 opens with ?new=1)
export default function Page() {
  return (
    <Suspense fallback={<div className="p-6"><ListPageSkeleton /></div>}>
      <BankRegister />
    </Suspense>
  );
}
