import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { UsersScreen } from "@/components/settings/users/users-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.users.label") };
}

export default function Page() {
  return (
    <Suspense>
      <UsersScreen />
    </Suspense>
  );
}
