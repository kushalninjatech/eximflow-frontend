// Notifications page (the bell drawer SH-05 is the shell's)
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { NotificationsScreen } from "@/components/operations/notifications-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("notifications.title") };
}

export default function Page() {
  return (
    <Suspense>
      <NotificationsScreen />
    </Suspense>
  );
}
