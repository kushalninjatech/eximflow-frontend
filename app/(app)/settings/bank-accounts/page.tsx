import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { BankAccountsScreen } from "@/components/settings/bank-accounts/bank-accounts-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.bank-accounts.label") };
}

export default function Page() {
  return <BankAccountsScreen />;
}
