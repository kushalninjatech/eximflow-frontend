// SH-04 Search results
import type { Metadata } from "next";
import { Suspense } from "react";
import { getShellT } from "@/components/shell/i18n-server";
import { SearchScreen } from "@/components/shell/search-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("search.title") };
}

export default function Page() {
  return (
    <Suspense>
      <SearchScreen />
    </Suspense>
  );
}
