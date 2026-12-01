// DEV-UI Component catalogue (plan §3.6): every primitive with its states, both themes, both densities.
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { Catalogue } from "./_catalogue/catalogue";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ui");
  return { title: t("catalogue.title"), robots: { index: false, follow: false } };
}

export default function CataloguePage() {
  return <Catalogue />;
}
