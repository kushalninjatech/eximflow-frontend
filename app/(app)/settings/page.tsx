import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { LEGACY_REDIRECTS } from "@/components/settings/sections";
import { SettingsHome } from "@/components/settings/home/settings-home";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("home.title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // The pre-rework screen used tabs on /settings: send those links to the new pages.
  const tab = (await searchParams).tab;
  const to = typeof tab === "string" ? LEGACY_REDIRECTS[`/settings?tab=${tab}`] : undefined;
  if (to) redirect(to);
  return <SettingsHome />;
}
