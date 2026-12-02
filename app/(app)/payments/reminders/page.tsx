// REM-01 Reminders
import type { Metadata } from "next";
import { Suspense } from "react";
import { RemindersScreen } from "@/components/money/reminders/reminders-screen";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("money");
  return { title: t("reminder.title") };
}

export default function Page() {
  return (
    <Suspense>
      <RemindersScreen />
    </Suspense>
  );
}
