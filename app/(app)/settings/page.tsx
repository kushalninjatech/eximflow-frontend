import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFallback, SettingsScreen } from "@/components/settings/settings-screen";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <SettingsScreen />
    </Suspense>
  );
}
