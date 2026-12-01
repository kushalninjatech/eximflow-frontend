// SH-07 Profile and preferences
import type { Metadata } from "next";
import { getShellT } from "@/components/shell/i18n-server";
import { ProfileScreen } from "@/components/shell/profile-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("nav.profile") };
}

export default function Page() {
  return <ProfileScreen />;
}
