// CAL-01 Deadlines calendar
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { CalendarScreen } from "@/components/operations/calendar-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("calendar.title") };
}

export default function Page() {
  return (
    <Suspense>
      <CalendarScreen />
    </Suspense>
  );
}
